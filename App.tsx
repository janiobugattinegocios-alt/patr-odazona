import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Plus, Loader2, Search, TrendingUp, AlertTriangle, CheckCircle, Camera, PenTool, X, Save, Trash2, PieChart, Filter, ArrowRight, Check, Package, Skull, Calendar, RefreshCcw, Truck } from 'lucide-react';
import StockRow from './components/StockRow';
import StatusCircle from './components/StatusCircle';
import BottomNav from './components/BottomNav';
import FinanceChart from './components/FinanceChart';
import POSView from './components/POSView';
import RecipeCard from './components/RecipeCard';
import CashFlowView from './components/CashFlowView';
import ManagementView from './components/ManagementView';
import EmployeesView from './components/EmployeesView';
import FixedCostsModal from './components/FixedCostsModal';
import LoginView from './components/LoginView';
import SuppliersModal from './components/SuppliersModal';
import { analyzeInvoiceImage } from './services/geminiService';
import { calculateFinancials, getTopProducts, calculateProductCost } from './utils/calculations';
import { Ingredient, Product, AppView, FixedCosts, Transaction, SalesChannel, Unit, SalesGoal, Employee } from './types';

const INITIAL_INGREDIENTS: Ingredient[] = [];

const INITIAL_PRODUCTS: Product[] = [];

const INITIAL_FIXED_COSTS: FixedCosts = {
    rent: 0,
    salaries: 0,
    utilities: 0,
    software: 0,
    marketing: 0,
    miscellaneous: 0,
    total: 0
};

const INITIAL_EMPLOYEES: Employee[] = [];

interface PendingStockItem {
    name: string;
    quantity: number;
    unit: Unit;
    totalPrice: number;
}

// Global Help to force Luanda Time (WAT - UTC+1) everywhere
const getLuandaDate = () => {
    return new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Luanda" }));
};

const formatLuandaYYYYMMDD = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export default function App() {
    // Authentication State
    const [isAuthenticated, setIsAuthenticated] = useState(() => {
        return localStorage.getItem('patrao_auth') === 'true';
    });
    const [currentUser, setCurrentUser] = useState<string | null>(() => {
        return localStorage.getItem('patrao_user');
    });

    const [currentView, setCurrentView] = useState<AppView>(AppView.DASHBOARD);
    const [ingredients, setIngredients] = useState<Ingredient[]>(INITIAL_INGREDIENTS);
    const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [fixedCosts, setFixedCosts] = useState<FixedCosts>(INITIAL_FIXED_COSTS);
    const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);

    // Dashboard Date Filter
    const [dashboardStartDate, setDashboardStartDate] = useState(() => {
        const d = getLuandaDate();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    });

    const [dashboardEndDate, setDashboardEndDate] = useState(() => {
        return formatLuandaYYYYMMDD(getLuandaDate());
    });

    // Sales Goals State
    const [monthlyGoalAmount, setMonthlyGoalAmount] = useState(0);
    const [salesGoal, setSalesGoal] = useState<SalesGoal>({
        type: 'DAILY',
        amount: 0
    });
    const [monthlyGoalLastUpdated, setMonthlyGoalLastUpdated] = useState<string>(() => {
        const d = getLuandaDate();
        d.setDate(d.getDate() - 31);
        return d.toISOString();
    });

    // Real-time Angola Time
    const [angolaTime, setAngolaTime] = useState(getLuandaDate());

    useEffect(() => {
        const timer = setInterval(() => {
            setAngolaTime(getLuandaDate());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    // Calculated Daily Goal: (Monthly Goal - Revenue So Far This Month) / Remaining Days
    const dailyGoalAmount = useMemo(() => {
        const now = angolaTime;
        const year = now.getFullYear();
        const month = now.getMonth();
        const currentDay = now.getDate();

        const monthStart = new Date(year, month, 1, 0, 0, 0, 0);
        const dayStart = new Date(year, month, currentDay, 0, 0, 0, 0);
        const monthEnd = new Date(year, month + 1, 0, 23, 59, 59, 999);

        const totalDaysInMonth = monthEnd.getDate();
        const remainingDays = totalDaysInMonth - currentDay + 1;

        // Revenue this month BEFORE today
        const revenueBeforeToday = transactions.reduce((sum, t) => {
            if (t.type === 'INCOME') {
                const tDate = new Date(t.date);
                if (tDate >= monthStart && tDate < dayStart) return sum + t.amount;
            }
            return sum;
        }, 0);

        const remainingTarget = Math.max(0, monthlyGoalAmount - revenueBeforeToday);
        return Math.round(remainingTarget / remainingDays);
    }, [monthlyGoalAmount, transactions, angolaTime.getDate()]);
    // Stock Search & Filter States
    const [stockSearch, setStockSearch] = useState('');
    const [stockFilterType, setStockFilterType] = useState<'ALL' | 'MASS' | 'VOL' | 'UNIT'>('ALL');

    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [breakEvenAlertShown, setBreakEvenAlertShown] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const [marginWarnings, setMarginWarnings] = useState<{ productName: string, newMargin: number }[]>([]);

    // States for Modals
    const [showManualStock, setShowManualStock] = useState(false);
    const [showFixedCostsModal, setShowFixedCostsModal] = useState(false);
    const [showSuppliersModal, setShowSuppliersModal] = useState(false);
    const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);
    const [deletingIngredientId, setDeletingIngredientId] = useState<string | null>(null);
    const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
    const [wasteIngredient, setWasteIngredient] = useState<{ item: Ingredient, quantity: string } | null>(null);

    // New State for Stock Review Flow
    const [pendingStockItems, setPendingStockItems] = useState<PendingStockItem[]>([]);
    const [pendingTransactionDesc, setPendingTransactionDesc] = useState<string>('');

    // Form States
    const [manualEntry, setManualEntry] = useState({
        name: '',
        quantity: '',
        unit: 'un' as Unit,
        totalPrice: ''
    });

    const fileInputRef = useRef<HTMLInputElement>(null);

    // Derived State: Filtered Transactions for Dashboard
    const dashboardFilteredTransactions = useMemo(() => {
        if (!dashboardStartDate || !dashboardEndDate) return transactions;
        const start = new Date(dashboardStartDate + 'T00:00:00');
        const end = new Date(dashboardEndDate + 'T23:59:59');

        return transactions.filter(t => {
            const d = new Date(t.date);
            return d >= start && d <= end;
        });
    }, [transactions, dashboardStartDate, dashboardEndDate]);

    // Derived State: Days in selected period
    const daysInPeriod = useMemo(() => {
        if (!dashboardStartDate || !dashboardEndDate) return 1;
        const start = new Date(dashboardStartDate);
        const end = new Date(dashboardEndDate);

        // Reset hours to avoid DST calculation errors
        start.setHours(12, 0, 0, 0);
        end.setHours(12, 0, 0, 0);

        const diffTime = Math.abs(end.getTime() - start.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        return Math.max(1, diffDays);
    }, [dashboardStartDate, dashboardEndDate]);

    const financials = useMemo(() => {
        return calculateFinancials(
            products,
            ingredients,
            fixedCosts,
            dashboardFilteredTransactions,
            salesGoal,
            daysInPeriod
        );
    }, [products, ingredients, dashboardFilteredTransactions, fixedCosts, salesGoal, daysInPeriod]);

    // Daily Progress Calculation
    const dailyGoalProgress = useMemo(() => {
        const now = angolaTime;
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

        const revenue = transactions.reduce((sum, t) => {
            if (t.type === 'INCOME') {
                const tDate = new Date(t.date);
                if (tDate >= start && tDate <= end) return sum + t.amount;
            }
            return sum;
        }, 0);
        return dailyGoalAmount > 0 ? Math.min(100, Math.round((revenue / dailyGoalAmount) * 100)) : 0;
    }, [transactions, dailyGoalAmount, angolaTime.getDate()]);

    // Monthly Progress Calculation
    const monthlyGoalProgress = useMemo(() => {
        const now = angolaTime;
        const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

        const revenue = transactions.reduce((sum, t) => {
            if (t.type === 'INCOME') {
                const tDate = new Date(t.date);
                if (tDate >= start && tDate <= end) return sum + t.amount;
            }
            return sum;
        }, 0);
        return monthlyGoalAmount > 0 ? Math.min(100, Math.round((revenue / monthlyGoalAmount) * 100)) : 0;
    }, [transactions, monthlyGoalAmount, angolaTime.getMonth()]);

    const managementGoalProgress = useMemo(() => {
        if (salesGoal.type === 'DAILY') return dailyGoalProgress;
        if (salesGoal.type === 'MONTHLY') return monthlyGoalProgress;

        // Custom Goal Logic
        if (salesGoal.type === 'CUSTOM' && salesGoal.startDate && salesGoal.endDate) {
            const start = new Date(salesGoal.startDate + 'T00:00:00');
            const end = new Date(salesGoal.endDate + 'T23:59:59');
            const revenue = transactions.reduce((sum, t) => {
                if (t.type === 'INCOME') {
                    const tDate = new Date(t.date);
                    if (tDate >= start && tDate <= end) return sum + t.amount;
                }
                return sum;
            }, 0);
            return salesGoal.amount > 0 ? Math.min(100, Math.round((revenue / salesGoal.amount) * 100)) : 0;
        }
        return 0;
    }, [salesGoal, dailyGoalProgress, monthlyGoalProgress, transactions]);

    const reports = useMemo(() => {
        // Pass filtered transactions to calculate "Best Sellers" for the period
        return getTopProducts(products, ingredients, dashboardFilteredTransactions);
    }, [products, ingredients, dashboardFilteredTransactions]);

    const filteredIngredients = useMemo(() => {
        return ingredients.filter(item => {
            const matchesSearch = item.name.toLowerCase().includes(stockSearch.toLowerCase());
            let matchesType = true;

            if (stockFilterType === 'MASS') matchesType = ['kg', 'g'].includes(item.unit);
            else if (stockFilterType === 'VOL') matchesType = ['l', 'ml'].includes(item.unit);
            else if (stockFilterType === 'UNIT') matchesType = ['un'].includes(item.unit);

            return matchesSearch && matchesType;
        });
    }, [ingredients, stockSearch, stockFilterType]);

    const totalStockValue = useMemo(() => {
        return ingredients.reduce((sum, item) => sum + (item.stockLevel * item.costPerUnit), 0);
    }, [ingredients]);

    // Effects for Alerts
    useEffect(() => {
        // Break Even Alert
        if (!breakEvenAlertShown && financials.netProfit > 0) {
            setToastMessage("🎉 Parabéns! Ponto de Equilíbrio atingido hoje!");
            setBreakEvenAlertShown(true);
            setTimeout(() => setToastMessage(null), 5000);
        }
    }, [financials.netProfit, breakEvenAlertShown]);

    // Margin Erosion Check Helper
    const checkMarginErosion = (updatedIngredients: Ingredient[], affectedIngredientIds: string[]) => {
        const warnings: { productName: string, newMargin: number }[] = [];

        // Filter products that use the affected ingredients
        const affectedProducts = products.filter(p =>
            p.recipe.some(r => affectedIngredientIds.includes(r.ingredientId))
        );

        affectedProducts.forEach(p => {
            const cost = calculateProductCost(p, updatedIngredients);
            const margin = (p.salePrice - cost) / p.salePrice;

            // Warn if margin drops below 30%
            if (margin < 0.30) {
                warnings.push({ productName: p.name, newMargin: margin });
            }
        });

        if (warnings.length > 0) {
            setMarginWarnings(warnings);
        }
    };

    // Handlers
    const handleSale = (product: Product, channel: SalesChannel, finalPricePerUnit: number, discountApplied: number, quantity: number = 1) => {
        // 1. Calculate Current Cost SNAPSHOT (Historical Accuracy) per unit
        const unitCost = calculateProductCost(product, ingredients);
        const totalCost = unitCost * quantity;
        const totalRevenue = finalPricePerUnit * quantity;

        // 2. Add Transaction with Snapshot Data
        const newTransaction: Transaction = {
            id: Date.now().toString(),
            type: 'INCOME',
            amount: totalRevenue, // The actual money received (after discount) for ALL items
            description: `Venda ${quantity}x ${product.name} ${discountApplied > 0 ? `(-${discountApplied}%)` : ''}`,
            date: getLuandaDate(),
            channel: channel,
            productId: product.id,
            productCost: totalCost, // FREEZE the cost at this moment (Total for the quantity)
            discountApplied: discountApplied,
            quantity: quantity
        };
        setTransactions(prev => [...prev, newTransaction]);

        // 3. Reduce Stock based on Recipe * Quantity
        const newIngredients = ingredients.map(ing => {
            const recipeItem = product.recipe.find(r => r.ingredientId === ing.id);
            if (recipeItem) {
                const totalReduction = recipeItem.quantity * quantity;
                return { ...ing, stockLevel: Math.max(0, ing.stockLevel - totalReduction) };
            }
            return ing;
        });
        setIngredients(newIngredients);

        // 4. Update Sales Count (for reports)
        setProducts(prev => prev.map(p => p.id === product.id ? { ...p, salesCount: p.salesCount + quantity } : p));

        setToastMessage(`Venda Registrada (${quantity}x)!`);
        setTimeout(() => setToastMessage(null), 2000);
    };

    const handleUpdateProduct = (updatedProduct: Product) => {
        setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
        setToastMessage("Produto atualizado!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    const handleDeleteProduct = (id: string) => {
        setDeletingProductId(id);
    };

    const confirmDeleteProduct = () => {
        if (!deletingProductId) return;
        setProducts(prev => prev.filter(p => p.id !== deletingProductId));
        setDeletingProductId(null);
        setToastMessage("Prato removido do cardápio!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    const handleCreateProduct = () => {
        const newProduct: Product = {
            id: Date.now().toString(),
            name: 'Novo Burger',
            salePrice: 0,
            monthlySalesEstimate: 0,
            salesCount: 0,
            recipe: [],
            image: ''
        };
        setProducts(prev => [...prev, newProduct]);
    };

    const handleAddExpense = (amount: number, description: string, category?: string) => {
        const newTransaction: Transaction = {
            id: Date.now().toString(),
            type: 'EXPENSE',
            amount: amount,
            description: description,
            category: category,
            date: getLuandaDate()
        };
        setTransactions(prev => [...prev, newTransaction]);
    };

    const handleUpdateFixedCosts = (newCosts: FixedCosts) => {
        setFixedCosts(newCosts);
        setToastMessage("Custos Fixos Atualizados!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    // Stock Management Handlers
    const handleEditIngredient = (item: Ingredient) => {
        setEditingIngredient(item);
    };

    const handleDeleteIngredient = (id: string) => {
        setDeletingIngredientId(id);
    };

    const confirmDeleteIngredient = () => {
        if (!deletingIngredientId) return;
        setIngredients(prev => prev.filter(i => i.id !== deletingIngredientId));
        setDeletingIngredientId(null);
        setToastMessage("Item removido do estoque!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    const handleWasteClick = (item: Ingredient) => {
        setWasteIngredient({ item, quantity: '' });
    };

    // Handler for Quick Purchase from StockRow
    const handleQuickPurchase = (item: Ingredient) => {
        setManualEntry({
            name: item.name,
            quantity: '',
            unit: item.unit,
            totalPrice: ''
        });
        setShowManualStock(true);
    };

    const confirmWaste = () => {
        if (!wasteIngredient || !wasteIngredient.quantity) return;
        const qty = parseFloat(wasteIngredient.quantity);
        if (isNaN(qty) || qty <= 0) {
            alert("Quantidade inválida");
            return;
        }

        // 1. Calculate Loss Value
        const lossValue = qty * wasteIngredient.item.costPerUnit;

        // 2. Reduce Stock
        const newIngredients = ingredients.map(i => {
            if (i.id === wasteIngredient.item.id) {
                return { ...i, stockLevel: Math.max(0, i.stockLevel - qty) };
            }
            return i;
        });
        setIngredients(newIngredients);

        // 3. Add Expense Transaction (Category: waste)
        const newTransaction: Transaction = {
            id: Date.now().toString(),
            type: 'EXPENSE',
            amount: lossValue,
            description: `Perda/Quebra: ${wasteIngredient.item.name} (${qty}${wasteIngredient.item.unit})`,
            category: 'waste',
            date: getLuandaDate()
        };
        setTransactions(prev => [...prev, newTransaction]);

        setToastMessage(`Perda registrada: -Kz ${lossValue.toLocaleString('pt-AO')}`);
        setWasteIngredient(null);
        setTimeout(() => setToastMessage(null), 3000);
    };

    const saveEditedIngredient = () => {
        if (!editingIngredient) return;

        const newIngredients = ingredients.map(i => i.id === editingIngredient.id ? editingIngredient : i);
        setIngredients(newIngredients);

        // Check for margin erosion caused by this edit
        checkMarginErosion(newIngredients, [editingIngredient.id]);

        setEditingIngredient(null);
        setToastMessage("Estoque atualizado!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    // Logic for Manual Stock Entry (Review Step)
    const submitManualEntry = () => {
        const { name, quantity, unit, totalPrice } = manualEntry;
        if (!name || !quantity || !totalPrice) {
            alert("Preencha todos os campos.");
            return;
        }

        const newItem: PendingStockItem = {
            name,
            quantity: parseFloat(quantity),
            unit: unit,
            totalPrice: parseFloat(totalPrice)
        };

        setPendingStockItems([newItem]);
        setPendingTransactionDesc(`Compra Manual (${name})`);
        setShowManualStock(false);
        setManualEntry({ name: '', quantity: '', unit: 'un', totalPrice: '' });
    };

    // Logic for AI Stock Entry (Review Step)
    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsAnalyzing(true);
        try {
            const result = await analyzeInvoiceImage(file);
            const pendingItems: PendingStockItem[] = result.items.map(item => ({
                name: item.name,
                quantity: item.quantity,
                unit: item.unit as Unit,
                totalPrice: item.totalPrice
            }));

            setPendingStockItems(pendingItems);
            setPendingTransactionDesc('Compra de Insumos (Nota AI)');

        } catch (error) {
            console.error(error);
            alert("Erro ao ler factura/recibo.");
        } finally {
            setIsAnalyzing(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    // Finalize Stock Update (After Review Modal)
    const processStockUpdate = () => {
        let newIngredients = [...ingredients];
        const affectedIds: string[] = [];
        let totalExpense = 0;

        pendingStockItems.forEach(item => {
            let finalQty = item.quantity;
            let finalUnit = item.unit;

            // Normalization Logic (Kg -> g, L -> ml)
            if (finalUnit === 'kg') {
                finalQty *= 1000;
                finalUnit = 'g';
            } else if (finalUnit === 'l') {
                finalQty *= 1000;
                finalUnit = 'ml';
            }

            // Try to find existing ingredient
            // Exact match first, then fuzzy
            let matchIndex = newIngredients.findIndex(ing => ing.name.toLowerCase() === item.name.toLowerCase());

            // If not found, try simple fuzzy (starts with) and unit compatibility check
            if (matchIndex === -1) {
                matchIndex = newIngredients.findIndex(ing =>
                    item.name.toLowerCase().startsWith(ing.name.toLowerCase().split(' ')[0].toLowerCase()) &&
                    // Simple unit compatibility check (mass vs mass, vol vs vol)
                    (
                        (['g', 'kg'].includes(ing.unit) && ['g', 'kg'].includes(finalUnit)) ||
                        (['ml', 'l'].includes(ing.unit) && ['ml', 'l'].includes(finalUnit)) ||
                        (ing.unit === 'un' && finalUnit === 'un')
                    )
                );
            }

            if (matchIndex >= 0) {
                const existingItem = newIngredients[matchIndex];

                // Calculate Weighted Average Cost
                const currentTotalValue = existingItem.stockLevel * existingItem.costPerUnit;
                const newTotalValue = currentTotalValue + item.totalPrice;
                const newTotalStock = existingItem.stockLevel + finalQty;

                existingItem.stockLevel = newTotalStock;
                existingItem.costPerUnit = newTotalValue / newTotalStock;

                affectedIds.push(existingItem.id);
            } else {
                // Create New
                const newItem: Ingredient = {
                    id: Date.now().toString() + Math.random().toString().slice(2, 5),
                    name: item.name,
                    stockLevel: finalQty,
                    unit: finalUnit, // Store normalized unit if converted, or raw if 'un'
                    minStockLevel: finalQty * 0.2,
                    costPerUnit: item.totalPrice / finalQty,
                    icon: '📦'
                };
                newIngredients.push(newItem);
            }
            totalExpense += item.totalPrice;
        });

        setIngredients(newIngredients);
        handleAddExpense(totalExpense, pendingTransactionDesc, 'purchase');

        if (affectedIds.length > 0) {
            checkMarginErosion(newIngredients, affectedIds);
        }

        setToastMessage("Estoque atualizado com sucesso!");
        setTimeout(() => setToastMessage(null), 3000);
        setPendingStockItems([]);
    };

    const updatePendingItem = (index: number, field: keyof PendingStockItem, value: string | number) => {
        const updated = [...pendingStockItems];
        updated[index] = { ...updated[index], [field]: value };
        setPendingStockItems(updated);
    };

    const removePendingItem = (index: number) => {
        setPendingStockItems(prev => prev.filter((_, i) => i !== index));
    };

    // --- EMPLOYEES LOGIC ---
    const handleAddEmployee = (newEmp: Employee) => {
        setEmployees(prev => [...prev, newEmp]);
        setToastMessage("Colaborador cadastrado!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    const handleUpdateEmployee = (updatedEmp: Employee) => {
        setEmployees(prev => prev.map(e => e.id === updatedEmp.id ? updatedEmp : e));
        setToastMessage("Colaborador atualizado!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    const handleDeleteEmployee = (id: string) => {
        if (window.confirm("Deseja realmente remover este colaborador?")) {
            setEmployees(prev => prev.filter(e => e.id !== id));
        }
    };

    const handlePaySalary = (employeeId: string, netAmount: number, date: string, ref: string, baseAmount: number, discount: number, reason: string) => {
        // 1. Add record to Employee History
        setEmployees(prev => prev.map(emp => {
            if (emp.id === employeeId) {
                return {
                    ...emp,
                    payments: [...emp.payments, {
                        id: Date.now().toString(),
                        amount: netAmount,
                        baseAmount,
                        discount,
                        discountReason: reason,
                        date,
                        monthRef: ref
                    }]
                };
            }
            return emp;
        }));

        // 2. Register Expense in Wallet (Only the NET amount that actually left the cash register)
        const employeeName = employees.find(e => e.id === employeeId)?.name || 'Colaborador';
        handleAddExpense(netAmount, `Salário: ${employeeName} (${ref})`, 'salaries');

        setToastMessage("Pagamento realizado e descontado!");
        setTimeout(() => setToastMessage(null), 2000);
    };

    const handleRegisterAbsence = (employeeId: string, date: string, reason: string) => {
        setEmployees(prev => prev.map(emp => {
            if (emp.id === employeeId) {
                return {
                    ...emp,
                    absences: [...(emp.absences || []), {
                        id: Date.now().toString(),
                        date,
                        reason
                    }]
                };
            }
            return emp;
        }));
        setToastMessage("Falta registrada com sucesso!");
        setTimeout(() => setToastMessage(null), 2000);
    };



    // Authentication Handler
    const handleLogin = (username: string, password: string): boolean => {
        // 1. Check Default SuperAdmin
        if (username === 'admin' && password === 'Patrao#2026') {
            const user = { username, name: 'Administrador' };
            setIsAuthenticated(true);
            setCurrentUser(username);
            localStorage.setItem('patrao_auth', 'true');
            localStorage.setItem('patrao_user', JSON.stringify(user));
            setToastMessage(`Bem-vindo, ${user.name}!`);
            setTimeout(() => setToastMessage(null), 3000);
            return true;
        }

        // 2. Check Registered Users in LocalStorage
        const usersRaw = localStorage.getItem('patrao_registered_users');
        const users = usersRaw ? JSON.parse(usersRaw) : {};

        if (users[username] && users[username].password === password) {
            const user = { username, name: users[username].name };
            setIsAuthenticated(true);
            setCurrentUser(username);
            localStorage.setItem('patrao_auth', 'true');
            localStorage.setItem('patrao_user', JSON.stringify(user));
            setToastMessage(`Bem-vindo, ${user.name}!`);
            setTimeout(() => setToastMessage(null), 3000);
            return true;
        }

        return false;
    };

    const handleRegister = (name: string, username: string, password: string): boolean => {
        const usersRaw = localStorage.getItem('patrao_registered_users');
        const users = usersRaw ? JSON.parse(usersRaw) : {};

        // Avoid duplicates or overwriting default admin
        if (users[username] || username === 'admin') return false;

        users[username] = { name, password };
        localStorage.setItem('patrao_registered_users', JSON.stringify(users));

        setToastMessage("Conta criada com sucesso! Faça login.");
        setTimeout(() => setToastMessage(null), 3000);
        return true;
    };

    const handleLogout = () => {
        setIsAuthenticated(false);
        setCurrentUser(null);
        localStorage.removeItem('patrao_auth');
        localStorage.removeItem('patrao_user');
        setToastMessage("Sessão encerrada");
        setTimeout(() => setToastMessage(null), 2000);
    };

    // Show Login Screen if not authenticated
    if (!isAuthenticated) {
        return <LoginView onLogin={handleLogin} onRegister={handleRegister} />;
    }

    return (
        <div className="min-h-screen bg-[#fcf6e3] font-body text-patrao-brown overflow-x-hidden selection:bg-patrao-red selection:text-white pb-24">

            {/* Hidden Inputs / Overlays */}
            <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />

            {isAnalyzing && (
                <div className="fixed inset-0 bg-black/80 z-[60] flex flex-col items-center justify-center text-cream px-4 text-center">
                    <Loader2 className="w-16 h-16 animate-spin mb-4 text-patrao-yellow" />
                    <h2 className="font-header text-2xl animate-pulse">Lendo Factura...</h2>
                </div>
            )}

            {/* Review Modal for Pending Stock Items */}
            {pendingStockItems.length > 0 && (
                <div className="fixed inset-0 bg-black/80 z-[70] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-cream p-4 sm:p-6 rounded-xl border-4 border-patrao-brown shadow-retro w-full max-w-lg relative max-h-[90vh] overflow-y-auto">
                        <button
                            onClick={() => setPendingStockItems([])}
                            className="absolute top-2 right-2 text-patrao-brown hover:text-patrao-red"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        <h3 className="font-header text-xl mb-1 text-center text-patrao-brown">Revisão de Entrada</h3>
                        <p className="text-xs text-center text-gray-500 mb-4">Verifique os dados antes de confirmar a atualização do estoque.</p>

                        <div className="space-y-3 mb-4">
                            {pendingStockItems.map((item, idx) => (
                                <div key={idx} className="bg-white p-3 rounded-lg border border-patrao-brown/20 flex flex-col gap-2 shadow-sm">
                                    {/* Row 1: Name */}
                                    <div className="flex gap-2">
                                        <input
                                            className="flex-1 p-1 border border-gray-300 rounded text-sm font-bold text-patrao-brown"
                                            value={item.name}
                                            onChange={(e) => updatePendingItem(idx, 'name', e.target.value)}
                                            placeholder="Nome do Item"
                                        />
                                        <button onClick={() => removePendingItem(idx)} className="text-patrao-red p-1 hover:bg-patrao-red/10 rounded">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                    {/* Row 2: Qty, Unit, Price */}
                                    <div className="flex gap-2 items-center">
                                        <div className="flex-1">
                                            <label className="text-[10px] uppercase font-bold text-gray-500">Qtd</label>
                                            <input
                                                type="number"
                                                className="w-full p-1 border border-gray-300 rounded text-sm font-bold"
                                                value={item.quantity}
                                                onChange={(e) => updatePendingItem(idx, 'quantity', parseFloat(e.target.value))}
                                            />
                                        </div>
                                        <div className="w-20">
                                            <label className="text-[10px] uppercase font-bold text-gray-500">Un</label>
                                            <select
                                                className="w-full p-1 border border-gray-300 rounded text-sm bg-white"
                                                value={item.unit}
                                                onChange={(e) => updatePendingItem(idx, 'unit', e.target.value)}
                                            >
                                                <option value="kg">kg</option>
                                                <option value="g">g</option>
                                                <option value="l">l</option>
                                                <option value="ml">ml</option>
                                                <option value="un">un</option>
                                            </select>
                                        </div>
                                        <div className="flex-1">
                                            <label className="text-[10px] uppercase font-bold text-gray-500">Total (Kz)</label>
                                            <input
                                                type="number"
                                                className="w-full p-1 border border-gray-300 rounded text-sm font-bold text-patrao-green"
                                                value={item.totalPrice}
                                                onChange={(e) => updatePendingItem(idx, 'totalPrice', parseFloat(e.target.value))}
                                            />
                                        </div>
                                    </div>
                                    {/* Conversion Hint */}
                                    {(item.unit === 'kg' || item.unit === 'l') && (
                                        <div className="text-[10px] text-patrao-brown/60 italic flex items-center gap-1 bg-patrao-yellow/10 p-1 rounded">
                                            <AlertTriangle className="w-3 h-3" />
                                            Será convertido para {item.quantity * 1000}{item.unit === 'kg' ? 'g' : 'ml'}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        <button
                            onClick={processStockUpdate}
                            className="w-full bg-patrao-green text-cream py-3 rounded-lg border-2 border-patrao-darkGreen font-header shadow-sm active:translate-y-1 flex justify-center items-center gap-2"
                        >
                            <CheckCircle className="w-4 h-4" /> CONFIRMAR ENTRADA
                        </button>
                    </div>
                </div>
            )}

            {/* Margin Erosion Warning Modal */}
            {marginWarnings.length > 0 && (
                <div className="fixed inset-0 bg-black/80 z-[80] flex items-center justify-center p-4 animate-in zoom-in-95 duration-200">
                    <div className="bg-cream p-6 rounded-xl border-4 border-patrao-red shadow-retro w-full max-w-sm text-center relative">
                        <button
                            onClick={() => setMarginWarnings([])}
                            className="absolute top-2 right-2 text-patrao-brown hover:text-patrao-red"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        <div className="w-16 h-16 bg-patrao-red rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-patrao-brown shadow-lg">
                            <AlertTriangle className="w-8 h-8 text-cream" />
                        </div>
                        <h3 className="font-header text-xl text-patrao-red mb-2 uppercase">Alerta de Margem!</h3>
                        <p className="text-sm text-patrao-brown mb-4 font-bold">O aumento no custo dos insumos reduziu a margem dos seguintes pratos para menos de 30%:</p>

                        <div className="bg-white rounded-lg border-2 border-patrao-brown/20 p-2 mb-4 max-h-40 overflow-y-auto text-left shadow-inner">
                            {marginWarnings.map((w, i) => (
                                <div key={i} className="flex justify-between items-center border-b border-dashed border-gray-200 last:border-0 py-2 px-1">
                                    <span className="font-bold text-sm text-patrao-brown">{w.productName}</span>
                                    <span className="text-white bg-patrao-red px-2 py-0.5 rounded text-xs font-bold shadow-sm">
                                        {(w.newMargin * 100).toFixed(1)}%
                                    </span>
                                </div>
                            ))}
                        </div>

                        <button
                            onClick={() => setMarginWarnings([])}
                            className="w-full bg-patrao-brown text-cream py-3 rounded-lg font-header border-2 border-patrao-brown hover:bg-patrao-brown/90 transition-colors shadow-sm active:translate-y-1"
                        >
                            ENTENDIDO
                        </button>
                    </div>
                </div>
            )}

            {/* Modal: Fixed Costs */}
            {showFixedCostsModal && (
                <FixedCostsModal
                    costs={fixedCosts}
                    onSave={handleUpdateFixedCosts}
                    onClose={() => setShowFixedCostsModal(false)}
                />
            )}


            {/* Modal: Suppliers */}
            {showSuppliersModal && (
                <SuppliersModal onClose={() => setShowSuppliersModal(false)} />
            )}

            {/* Modal: Report Waste/Loss */}
            {wasteIngredient && (
                <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-cream p-6 rounded-xl border-4 border-patrao-red shadow-retro w-full max-w-sm relative">
                        <button
                            onClick={() => setWasteIngredient(null)}
                            className="absolute top-2 right-2 text-patrao-brown hover:text-patrao-red"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        <div className="text-center mb-4">
                            <div className="bg-patrao-red w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-2 border-2 border-patrao-brown">
                                <Skull className="text-cream w-6 h-6" />
                            </div>
                            <h3 className="font-header text-lg text-patrao-red uppercase">Registrar Perda</h3>
                            <p className="text-xs text-gray-600 font-bold">{wasteIngredient.item.name}</p>
                        </div>

                        <div className="mb-4">
                            <label className="block text-xs font-bold mb-1">Quantidade Desperdiçada ({wasteIngredient.item.unit})</label>
                            <input
                                type="number"
                                autoFocus
                                className="w-full p-3 rounded-lg border-2 border-patrao-red/30 bg-white font-header text-xl text-center text-patrao-brown"
                                placeholder="0.00"
                                value={wasteIngredient.quantity}
                                onChange={(e) => setWasteIngredient({ ...wasteIngredient, quantity: e.target.value })}
                            />
                        </div>

                        <button
                            onClick={confirmWaste}
                            className="w-full bg-patrao-red text-cream py-3 rounded-lg border-2 border-patrao-darkRed font-header shadow-sm active:translate-y-1 flex justify-center items-center gap-2"
                        >
                            <ArrowRight className="w-4 h-4" /> CONFIRMAR PREJUÍZO
                        </button>
                    </div>
                </div>
            )}

            {/* Modal: Delete Ingredient Confirmation */}
            {deletingIngredientId && (
                <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-cream p-6 rounded-xl border-4 border-patrao-brown shadow-retro w-full max-w-sm text-center relative">
                        <h3 className="font-header text-xl mb-2 text-patrao-brown">Excluir Insumo</h3>
                        <p className="text-sm text-gray-600 mb-6">Tem certeza que deseja remover este item do estoque? Essa ação não pode ser desfeita.</p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setDeletingIngredientId(null)}
                                className="flex-1 py-3 rounded-lg border-2 border-patrao-brown font-bold hover:bg-white transition-colors"
                            >
                                CANCELAR
                            </button>
                            <button
                                onClick={confirmDeleteIngredient}
                                className="flex-1 py-3 rounded-lg bg-patrao-red text-white border-2 border-patrao-darkRed font-bold shadow-sm active:translate-y-1"
                            >
                                EXCLUIR
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Delete Product Confirmation */}
            {deletingProductId && (
                <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-cream p-6 rounded-xl border-4 border-patrao-brown shadow-retro w-full max-w-sm text-center relative">
                        <h3 className="font-header text-xl mb-2 text-patrao-brown">Excluir Prato</h3>
                        <p className="text-sm text-gray-600 mb-6">Tem certeza que deseja remover este prato do cardápio?</p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setDeletingProductId(null)}
                                className="flex-1 py-3 rounded-lg border-2 border-patrao-brown font-bold hover:bg-white transition-colors"
                            >
                                CANCELAR
                            </button>
                            <button
                                onClick={confirmDeleteProduct}
                                className="flex-1 py-3 rounded-lg bg-patrao-red text-white border-2 border-patrao-darkRed font-bold shadow-sm active:translate-y-1"
                            >
                                EXCLUIR
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Manual Stock Entry */}
            {showManualStock && (
                <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-cream p-6 rounded-xl border-4 border-patrao-brown shadow-retro w-full max-w-sm relative">
                        <button
                            onClick={() => setShowManualStock(false)}
                            className="absolute top-2 right-2 text-patrao-brown hover:text-patrao-red"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        <h3 className="font-header text-xl mb-4 text-center">Entrada de Estoque</h3>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold mb-1">Item (Nome)</label>
                                <input
                                    list="ingredients-list"
                                    className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                    placeholder="Ex: Pão, Carne..."
                                    value={manualEntry.name}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        const existing = ingredients.find(i => i.name.toLowerCase() === val.toLowerCase());
                                        setManualEntry({
                                            ...manualEntry,
                                            name: val,
                                            // If existing, we keep the unit but allow user to change it to provoke conversion
                                            unit: existing ? existing.unit : manualEntry.unit
                                        });
                                    }}
                                />
                                <datalist id="ingredients-list">
                                    {ingredients.map(i => <option key={i.id} value={i.name} />)}
                                </datalist>
                            </div>

                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <label className="block text-xs font-bold mb-1">Quantidade</label>
                                    <input
                                        type="number"
                                        className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                        placeholder="0.00"
                                        value={manualEntry.quantity}
                                        onChange={(e) => setManualEntry({ ...manualEntry, quantity: e.target.value })}
                                    />
                                </div>
                                <div className="w-24">
                                    <label className="block text-xs font-bold mb-1">Unidade</label>
                                    <select
                                        className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                        value={manualEntry.unit}
                                        onChange={(e) => setManualEntry({ ...manualEntry, unit: e.target.value as Unit })}
                                    >
                                        <option value="un">un</option>
                                        <option value="kg">kg</option>
                                        <option value="g">g</option>
                                        <option value="l">l</option>
                                        <option value="ml">ml</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold mb-1">Custo de Aquisição (Total Kz)</label>
                                <input
                                    type="number"
                                    className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                    placeholder="Kz 0,00"
                                    value={manualEntry.totalPrice}
                                    onChange={(e) => setManualEntry({ ...manualEntry, totalPrice: e.target.value })}
                                />
                                <p className="text-[10px] text-gray-500 mt-1">
                                    *Você poderá revisar esses dados antes de confirmar.
                                </p>
                            </div>

                            <button
                                onClick={submitManualEntry}
                                className="w-full bg-patrao-green text-cream py-3 rounded-lg border-2 border-patrao-darkGreen font-header mt-2 shadow-sm active:translate-y-1 flex justify-center items-center gap-2"
                            >
                                <ArrowRight className="w-4 h-4" /> REVISAR ENTRADA
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Edit Ingredient */}
            {editingIngredient && (
                <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-cream p-6 rounded-xl border-4 border-patrao-brown shadow-retro w-full max-w-sm relative">
                        <button
                            onClick={() => setEditingIngredient(null)}
                            className="absolute top-2 right-2 text-patrao-brown hover:text-patrao-red"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        <h3 className="font-header text-xl mb-4 text-center">Editar Item</h3>
                        <div className="space-y-3">
                            <div className="flex gap-2">
                                <div className="w-16">
                                    <label className="block text-xs font-bold mb-1">Ícone</label>
                                    <input
                                        type="text"
                                        className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white text-center text-xl"
                                        value={editingIngredient.icon}
                                        onChange={(e) => setEditingIngredient({ ...editingIngredient, icon: e.target.value })}
                                        maxLength={2}
                                    />
                                </div>
                                <div className="flex-1">
                                    <label className="block text-xs font-bold mb-1">Nome</label>
                                    <input
                                        type="text"
                                        className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                        value={editingIngredient.name}
                                        onChange={(e) => setEditingIngredient({ ...editingIngredient, name: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <label className="block text-xs font-bold mb-1">Estoque Atual (Correção)</label>
                                    <input
                                        type="number"
                                        className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white font-bold"
                                        value={editingIngredient.stockLevel}
                                        onChange={(e) => setEditingIngredient({ ...editingIngredient, stockLevel: parseFloat(e.target.value) })}
                                    />
                                </div>
                                <div className="w-24">
                                    <label className="block text-xs font-bold mb-1">Unidade</label>
                                    <select
                                        className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                        value={editingIngredient.unit}
                                        onChange={(e) => setEditingIngredient({ ...editingIngredient, unit: e.target.value as Unit })}
                                    >
                                        <option value="un">un</option>
                                        <option value="kg">kg</option>
                                        <option value="g">g</option>
                                        <option value="l">l</option>
                                        <option value="ml">ml</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold mb-1">Alerta Mínimo</label>
                                <input
                                    type="number"
                                    className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                    value={editingIngredient.minStockLevel}
                                    onChange={(e) => setEditingIngredient({ ...editingIngredient, minStockLevel: parseFloat(e.target.value) })}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold mb-1">Custo Médio Unitário (Kz)</label>
                                <input
                                    type="number"
                                    className="w-full p-2 rounded border-2 border-patrao-brown/30 bg-white"
                                    value={editingIngredient.costPerUnit}
                                    onChange={(e) => setEditingIngredient({ ...editingIngredient, costPerUnit: parseFloat(e.target.value) })}
                                />
                                <p className="text-[10px] text-gray-500 mt-1">
                                    *Atenção: Alterar este valor impacta o cálculo de lucro dos pratos.
                                </p>
                            </div>

                            <button
                                onClick={saveEditedIngredient}
                                className="w-full bg-patrao-brown text-cream py-3 rounded-lg border-2 border-patrao-brown font-header mt-2 shadow-sm active:translate-y-1 flex justify-center items-center gap-2"
                            >
                                <Save className="w-4 h-4" /> SALVAR ALTERAÇÕES
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {toastMessage && (
                <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-[70] bg-patrao-brown text-cream px-6 py-3 rounded-full shadow-lg border-2 border-patrao-yellow animate-in slide-in-from-top-4 font-bold flex gap-2 items-center whitespace-nowrap">
                    <CheckCircle className="text-patrao-green" />
                    {toastMessage}
                </div>
            )}

            {/* Header */}
            <header className="pt-6 pb-2 px-3 sm:px-4 flex justify-between items-start bg-[#fcf6e3] sticky top-0 z-40 shadow-sm">
                <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                        <div className="text-[10px] bg-patrao-red text-cream inline-block px-2 rounded-full font-bold border border-patrao-brown">
                            WAT (LUANDA)
                        </div>
                        <div className="text-[10px] font-bold text-patrao-brown animate-pulse">
                            {angolaTime.toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </div>
                    </div>
                    <h1 className="font-header text-xl sm:text-2xl text-patrao-red leading-none drop-shadow-sm">
                        O PATRÃO
                    </h1>
                    <div className="text-[9px] font-bold text-gray-400 mt-1 uppercase">
                        {angolaTime.toLocaleDateString('pt-AO', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
                    </div>
                </div>
                <div className="text-right flex flex-col items-end">
                    <div className="flex gap-2 items-center mb-1">
                        <div className="text-[10px] sm:text-xs font-bold text-gray-500">Resultado (Período)</div>
                        <button
                            onClick={handleLogout}
                            className="bg-patrao-brown/5 p-1 rounded hover:bg-patrao-red/10 text-patrao-brown hover:text-patrao-red transition-colors"
                            title="Sair"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    </div>
                    <div className={`font-header text-base sm:text-lg ${financials.dailyProfit >= 0 ? 'text-patrao-green' : 'text-patrao-red'}`}>
                        Kz {financials.dailyProfit.toLocaleString('pt-AO', { maximumFractionDigits: 0 })}
                    </div>
                </div>
            </header>

            <main className="px-3 sm:px-4 mt-4 max-w-lg mx-auto pb-10">

                {/* VIEW: DASHBOARD */}
                {currentView === AppView.DASHBOARD && (
                    <div className="space-y-6 animate-in fade-in duration-500">

                        {/* Dashboard Date Filter */}
                        <div className="bg-white p-3 rounded-xl border border-patrao-brown/20 shadow-sm flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                <div className="bg-patrao-brown/10 p-2 rounded-lg">
                                    <Calendar className="w-4 h-4 text-patrao-brown" />
                                </div>
                                <span className="text-xs font-bold text-gray-500 sm:hidden">Filtrar Período</span>
                            </div>
                            <div className="flex gap-2 flex-1 w-full">
                                <div className="flex-1">
                                    <label className="text-[9px] uppercase font-bold text-gray-500 block">Início</label>
                                    <input
                                        type="date"
                                        className="w-full text-xs font-bold text-patrao-brown bg-transparent border-b border-gray-300 focus:border-patrao-brown outline-none"
                                        value={dashboardStartDate}
                                        onChange={(e) => setDashboardStartDate(e.target.value)}
                                    />
                                </div>
                                <div className="flex-1">
                                    <label className="text-[9px] uppercase font-bold text-gray-500 block">Fim</label>
                                    <input
                                        type="date"
                                        className="w-full text-xs font-bold text-patrao-brown bg-transparent border-b border-gray-300 focus:border-patrao-brown outline-none"
                                        value={dashboardEndDate}
                                        onChange={(e) => setDashboardEndDate(e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* 3 Thermometers (Actionable Buttons) */}
                        <div className="grid grid-cols-3 gap-2">
                            <StatusCircle
                                type={financials.netProfit >= 0 ? 'profit' : 'cost'}
                                label="Lucro"
                                value={`${financials.netProfit >= 0 ? '+' : ''}${Math.round(financials.netProfit / 1000)}k`}
                                subLabel="Kz Líquido"
                                onClick={() => {
                                    const el = document.getElementById('chart-section');
                                    el?.scrollIntoView({ behavior: 'smooth' });
                                }}
                            />
                            <StatusCircle
                                type={financials.salesGoalProgress >= 80 ? 'profit' : financials.salesGoalProgress >= 40 ? 'warning' : 'cost'}
                                label="Metas"
                                value={`${financials.salesGoalProgress}%`}
                                subLabel="Batido"
                                onClick={() => setCurrentView(AppView.MANAGEMENT)}
                            />
                            <StatusCircle
                                type={financials.breakEvenUnits <= 5 ? 'profit' : financials.breakEvenUnits <= 15 ? 'warning' : 'cost'}
                                label="Ponto Eq."
                                value={Math.max(0, financials.breakEvenUnits)}
                                subLabel="Ref/Hoje"
                                onClick={() => {
                                    setToastMessage(`Faltam ${Math.max(0, financials.breakEvenUnits)} pratos hoje para cobrir todos os custos.`);
                                    setTimeout(() => setToastMessage(null), 4000);
                                }}
                            />
                        </div>

                        {/* Goals Progress Bars */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="bg-white p-3 rounded-xl border-2 border-patrao-brown shadow-retro-sm">
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-[10px] font-bold uppercase text-gray-500">Meta Diária</span>
                                    <span className="font-header text-lg text-patrao-brown">{dailyGoalProgress}%</span>
                                </div>
                                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden border border-patrao-brown/10 shadow-inner">
                                    <div
                                        className="bg-patrao-green h-full transition-all duration-1000"
                                        style={{ width: `${dailyGoalProgress}%` }}
                                    ></div>
                                </div>
                            </div>
                            <div className="bg-white p-3 rounded-xl border-2 border-patrao-brown shadow-retro-sm">
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-[10px] font-bold uppercase text-gray-500">Meta Mensal</span>
                                    <span className="font-header text-lg text-patrao-brown">{monthlyGoalProgress}%</span>
                                </div>
                                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden border border-patrao-brown/10 shadow-inner">
                                    <div
                                        className="bg-patrao-yellow h-full transition-all duration-1000"
                                        style={{ width: `${monthlyGoalProgress}%` }}
                                    ></div>
                                </div>
                            </div>
                        </div>

                        {/* Chart */}
                        <div id="chart-section" className="bg-cream-dark p-4 rounded-xl border-2 border-patrao-brown shadow-retro">
                            <h3 className="font-header text-lg mb-2">Visão Financeira ({daysInPeriod} dias)</h3>
                            <FinanceChart data={financials} />
                        </div>

                        {/* CMV Card */}
                        <div className="bg-white p-4 rounded-xl border-2 border-patrao-brown shadow-retro flex justify-between items-center">
                            <div>
                                <h3 className="font-header text-sm text-patrao-brown uppercase mb-1 flex items-center gap-2">
                                    <PieChart className="w-4 h-4" /> Custo Mercadoria
                                </h3>
                                <div className="text-xl sm:text-2xl font-header text-patrao-red">Kz {financials.cmvTotal.toLocaleString('pt-AO')}</div>
                            </div>
                            <div className="text-right">
                                <div className={`text-2xl sm:text-3xl font-header ${financials.cmvPercentage > 35 ? 'text-patrao-red' : 'text-patrao-green'}`}>{financials.cmvPercentage.toFixed(1)}%</div>
                                <div className="text-[10px] text-gray-500 font-bold uppercase">da Receita Bruta</div>
                            </div>
                        </div>

                        {/* Top Reports - Stacks on small screens */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="bg-white p-3 rounded-lg border border-patrao-brown/20 shadow-sm">
                                <h4 className="text-xs font-bold uppercase text-gray-500 mb-2 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> Mais Vendidos (Período)</h4>
                                {reports.bestSellers.map((p, i) => (
                                    <div key={p.id} className="text-xs font-bold text-patrao-brown border-b border-dashed border-gray-200 py-1 flex justify-between">
                                        <span>#{i + 1} {p.name}</span>
                                        <span className="text-gray-400">{(p as any).periodSales || 0}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="bg-white p-3 rounded-lg border border-patrao-brown/20 shadow-sm">
                                <h4 className="text-xs font-bold uppercase text-gray-500 mb-2 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> + Lucrativos (Teórico)</h4>
                                {reports.mostProfitable.map((p, i) => (
                                    <div key={p.id} className="text-xs font-bold text-patrao-green border-b border-dashed border-gray-200 py-1">
                                        #{i + 1} {p.name}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* VIEW: POS */}
                {currentView === AppView.POS && (
                    <POSView products={products} ingredients={ingredients} onSale={handleSale} />
                )}

                {/* VIEW: STOCK */}
                {currentView === AppView.STOCK && (
                    <div className="space-y-4 pb-20 animate-in slide-in-from-right duration-500">
                        {/* Header and Controls */}
                        <div className="space-y-2">
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                                    <input
                                        type="text"
                                        placeholder="Buscar insumo..."
                                        className="w-full pl-9 p-2 rounded-lg border-2 border-patrao-brown/20 bg-white"
                                        value={stockSearch}
                                        onChange={(e) => setStockSearch(e.target.value)}
                                    />
                                </div>
                                {/* Manual Entry Button */}
                                <button
                                    onClick={() => setShowManualStock(true)}
                                    className="bg-patrao-brown text-cream px-2 sm:px-3 rounded-lg border-2 border-patrao-brown shadow-sm active:translate-y-1 font-bold text-[10px] sm:text-xs flex flex-col items-center justify-center leading-none"
                                >
                                    <PenTool className="w-4 h-4 mb-0.5" />
                                    Entrada
                                </button>
                                {/* Camera Button (AI) */}
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    className="bg-patrao-red text-cream px-2 sm:px-3 rounded-lg border-2 border-patrao-darkRed shadow-sm active:translate-y-1 font-bold text-[10px] sm:text-xs flex flex-col items-center justify-center leading-none"
                                >
                                    <Camera className="w-4 h-4 mb-0.5" />
                                    Foto
                                </button>
                                {/* Suppliers Button */}
                                <button
                                    onClick={() => setShowSuppliersModal(true)}
                                    className="bg-zinc-800 text-cream px-2 sm:px-3 rounded-lg border-2 border-zinc-900 shadow-sm active:translate-y-1 font-bold text-[10px] sm:text-xs flex flex-col items-center justify-center leading-none"
                                >
                                    <Truck className="w-4 h-4 mb-0.5" />
                                    Fornecedores
                                </button>
                            </div>

                            {/* Filters */}
                            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                                {[
                                    { id: 'ALL', label: 'Todos' },
                                    { id: 'MASS', label: 'Kg / g' },
                                    { id: 'VOL', label: 'L / ml' },
                                    { id: 'UNIT', label: 'Un' }
                                ].map(f => (
                                    <button
                                        key={f.id}
                                        onClick={() => setStockFilterType(f.id as any)}
                                        className={`px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap transition-colors ${stockFilterType === f.id
                                            ? 'bg-patrao-brown text-cream border-patrao-brown'
                                            : 'bg-white text-patrao-brown border-patrao-brown/20 hover:bg-gray-50'
                                            }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="bg-[#fef9e7] p-3 sm:p-4 rounded-xl border-2 border-patrao-brown shadow-retro space-y-2">
                            {filteredIngredients.length > 0 ? (
                                filteredIngredients.map(item => (
                                    <StockRow
                                        key={item.id}
                                        item={item}
                                        products={products}
                                        onEdit={handleEditIngredient}
                                        onDelete={handleDeleteIngredient}
                                        onWaste={handleWasteClick}
                                        onQuickPurchase={handleQuickPurchase}
                                    />
                                ))
                            ) : (
                                <div className="text-center py-6 text-gray-400 italic text-sm">
                                    Nenhum item encontrado.
                                </div>
                            )}
                        </div>

                        <div className="bg-patrao-brown text-cream p-4 rounded-xl border-4 border-patrao-brown shadow-retro flex justify-between items-center relative overflow-hidden mt-4">
                            <div className="absolute top-0 right-0 w-24 h-full bg-white/5 -skew-x-12 pointer-events-none"></div>

                            <div className="flex items-center gap-3 z-10">
                                <div className="bg-patrao-yellow p-2.5 rounded-lg text-patrao-brown border-2 border-patrao-brown shadow-sm">
                                    <Package className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="font-header text-base leading-none mb-1">Total em Estoque</h3>
                                    <p className="text-[10px] opacity-70 font-bold uppercase tracking-wide">Valor Patrimonial Total</p>
                                </div>
                            </div>

                            <div className="text-right z-10">
                                <div className="font-header text-xl sm:text-2xl text-patrao-yellow drop-shadow-md">
                                    Kz {totalStockValue.toLocaleString('pt-AO', { maximumFractionDigits: 0 })}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* VIEW: RECIPES */}
                {currentView === AppView.RECIPES && (
                    <div className="pb-20 animate-in slide-in-from-right duration-500">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="font-header text-xl">Fichas Técnicas</h2>
                            <button
                                onClick={handleCreateProduct}
                                className="bg-patrao-yellow text-patrao-brown px-3 py-1 rounded-lg border-2 border-patrao-brown shadow-sm font-bold text-xs flex items-center gap-1 active:translate-y-1"
                            >
                                <Plus className="w-4 h-4" /> NOVO PRATO
                            </button>
                        </div>
                        {products.map(p => (
                            <RecipeCard
                                key={p.id}
                                product={p}
                                ingredients={ingredients}
                                onUpdate={handleUpdateProduct}
                                onDelete={handleDeleteProduct}
                            />
                        ))}
                    </div>
                )}

                {/* VIEW: FINANCE */}
                {currentView === AppView.FINANCE && (
                    <CashFlowView
                        transactions={transactions}
                        fixedCosts={fixedCosts}
                        onAddTransaction={handleAddExpense}
                        onOpenFixedCostsModal={() => setShowFixedCostsModal(true)}
                    />
                )}

                {/* VIEW: MANAGEMENT */}
                {currentView === AppView.MANAGEMENT && (
                    <ManagementView
                        products={products}
                        ingredients={ingredients}
                        fixedCosts={fixedCosts}
                        financials={{
                            ...financials,
                            salesGoalProgress: managementGoalProgress,
                            dailyGoalProgress,
                            monthlyGoalProgress
                        }}
                        transactions={transactions}
                        salesGoal={salesGoal}
                        dailyGoalAmount={dailyGoalAmount}
                        monthlyGoalAmount={monthlyGoalAmount}
                        monthlyGoalLastUpdated={monthlyGoalLastUpdated}
                        onUpdateGoal={(newGoal) => {
                            if (newGoal.type === 'MONTHLY') {
                                // Block changes IF already updated in the current month (WAT)
                                const lastUpdate = new Date(monthlyGoalLastUpdated);
                                const now = getLuandaDate();

                                const isSameMonth = lastUpdate.getMonth() === now.getMonth() &&
                                    lastUpdate.getFullYear() === now.getFullYear();

                                if (isSameMonth) {
                                    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
                                    const diffMs = nextMonth.getTime() - now.getTime();
                                    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

                                    setToastMessage(`Bloqueio: A meta mensal só pode ser alterada no próximo mês (${diffDays} dias restantes).`);
                                    setTimeout(() => setToastMessage(null), 4000);
                                    return;
                                }

                                setMonthlyGoalAmount(newGoal.amount);
                                setMonthlyGoalLastUpdated(getLuandaDate().toISOString());
                                setSalesGoal(newGoal);
                                setToastMessage("Meta Mensal atualizada!");
                            } else {
                                if (newGoal.type === 'DAILY') {
                                    // Daily goal is calculated, but we set the salesGoal object to keep UI in sync
                                    setSalesGoal({
                                        ...newGoal,
                                        amount: dailyGoalAmount // Force use calculated amount
                                    });
                                } else {
                                    setSalesGoal(newGoal);
                                }
                            }

                            setToastMessage(`Meta ${newGoal.type === 'DAILY' ? 'Diária' : newGoal.type === 'MONTHLY' ? 'Mensal' : 'Personalizada'} atualizada!`);
                            setTimeout(() => setToastMessage(null), 3000);
                        }}
                    />
                )}

                {/* VIEW: EMPLOYEES (New) */}
                {currentView === AppView.EMPLOYEES && (
                    <EmployeesView
                        employees={employees}
                        onAddEmployee={handleAddEmployee}
                        onUpdateEmployee={handleUpdateEmployee}
                        onPaySalary={handlePaySalary}
                        onDeleteEmployee={handleDeleteEmployee}
                        onRegisterAbsence={handleRegisterAbsence}
                    />
                )}

            </main>

            <BottomNav currentView={currentView} onChange={setCurrentView} />
        </div>
    );
}