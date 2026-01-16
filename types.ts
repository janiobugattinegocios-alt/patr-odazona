
export type Unit = 'kg' | 'g' | 'l' | 'ml' | 'un';

export type SalesChannel = 'BALCAO' | 'TUPUCA_MANO' | 'WHATSAPP';

export interface Ingredient {
  id: string;
  name: string;
  stockLevel: number;
  unit: Unit;
  minStockLevel: number;
  costPerUnit: number;
  icon: string;
  supplierId?: string;
}

export interface RecipeItem {
  ingredientId: string;
  quantity: number;
  unit: Unit;
}

export interface Product {
  id: string;
  name: string;
  salePrice: number;
  recipe: RecipeItem[];
  monthlySalesEstimate: number;
  image?: string; // URL or emoji
  salesCount: number; // For "Top Best Sellers"
}

export interface FixedCosts {
  rent: number;
  salaries: number;
  utilities: number;
  software: number;
  marketing: number;
  miscellaneous: number;
  total: number;
}

export type GoalType = 'DAILY' | 'MONTHLY' | 'CUSTOM';

export interface SalesGoal {
  type: GoalType;
  amount: number;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
}

export interface Transaction {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  amount: number; // The actual revenue realized (after discounts)
  description: string;
  date: Date;
  category?: string; // Now includes 'waste'
  channel?: SalesChannel;
  // Historical Snapshot Data
  productId?: string;
  productCost?: number; // The CMV at the specific moment of sale
  discountApplied?: number; // Percentage or value for record keeping
  quantity?: number; // Number of items sold in this transaction
}

export interface FinancialHealth {
  grossRevenue: number;
  totalFixedCosts: number;
  variableCosts: number;
  cmvTotal: number; // New field for specific Cost of Goods Sold
  netProfit: number;
  breakEvenUnits: number;
  cmvPercentage: number;
  salesGoalProgress: number; // % of goal met (Legacy/Main)
  dailyGoalProgress: number; // % of daily goal
  monthlyGoalProgress: number; // % of monthly goal
  dailyProfit: number;
  wasteTotal: number; // Total losses from waste
}

export interface InvoiceItem {
  name: string;
  quantity: number;
  unit: string;
  totalPrice: number;
}

export interface InvoiceAnalysis {
  items: InvoiceItem[];
  total: number;
}

export interface ExpenseAnalysis {
  total: number;
  description: string;
  category: string;
}

export interface SalaryPayment {
  id: string;
  amount: number; // Valor Líquido Pago
  baseAmount: number; // Valor Bruto considerado
  discount: number; // Valor descontado
  discountReason?: string; // Motivo
  date: string; // ISO Date String
  monthRef?: string; // Referência (Ex: Janeiro/2024)
}

export interface Absence {
  id: string;
  date: string; // ISO Date String
  reason: string;
}

export interface Employee {
  id: string;
  name: string;
  documentId: string; // Bilhete de Identidade / Passaporte number
  documentFile?: string; // Base64 do PDF do documento
  role: string;
  phone?: string;
  photo?: string;
  baseSalary: number; // Salário Base predefinido
  payments: SalaryPayment[];
  absences: Absence[]; // Registro de Faltas
  admissionDate: string;
}

export enum AppView {
  DASHBOARD = 'dashboard',
  POS = 'pos',
  STOCK = 'stock',
  RECIPES = 'recipes',
  FINANCE = 'finance',
  MANAGEMENT = 'management',
  EMPLOYEES = 'employees',
  SUPPLIERS = 'suppliers'
}

export interface Supplier {
  id: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  category?: string;
}

export type UserRole = 'admin' | 'manager' | 'staff' | 'chef';

export interface Profile {
  id: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
}