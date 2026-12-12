import { gql } from '@apollo/client';

export type TransactionType = 'COST' | 'EARNING';

export interface Category {
  id: string;
  name: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amountMinor: number;
  date: string;
  note: string | null;
  category: Category;
}

export interface CategoryTotal {
  category: Category;
  type: TransactionType;
  totalMinor: number;
}

export interface Dashboard {
  month: string;
  totalIncomeMinor: number;
  totalOutcomeMinor: number;
  balanceMinor: number;
  byCategory: CategoryTotal[];
}

/** One month's figures within a year summary. */
export interface MonthBalance {
  /** `YYYY-MM`. */
  month: string;
  totalIncomeMinor: number;
  totalOutcomeMinor: number;
  balanceMinor: number;
}

export interface YearSummary {
  year: number;
  totalIncomeMinor: number;
  totalOutcomeMinor: number;
  balanceMinor: number;
  byCategory: CategoryTotal[];
  /** Twelve entries, January to December. */
  byMonth: MonthBalance[];
}

export interface TransactionInput {
  type: TransactionType;
  amountMinor: number;
  date: string;
  categoryId: string;
  note: string | null;
}

/** Operation names refetched after any mutation so totals and lists stay in sync. */
export const LEDGER_QUERIES = ['Dashboard', 'Transactions', 'SpendingAnalysis'];

/** One cost group's month total compared with its average over the previous 12 months. */
export interface GroupAnalysis {
  /** Group code, e.g. `TR`. */
  group: string;
  currentMonthMinor: number;
  monthlyAverageMinor: number;
  /** currentMonthMinor - monthlyAverageMinor; negative when under the average. */
  differenceMinor: number;
  overAverage: boolean;
}

export interface SpendingAnalysis {
  month: string;
  /** First and last months (`YYYY-MM`) of the averaging window. */
  averageFrom: string;
  averageTo: string;
  /** Seven entries: TR, FO, HO, EN, HE, CL, KI. */
  groups: GroupAnalysis[];
  /** All cost categories combined; `group` is "Total". */
  total: GroupAnalysis;
}

export const SPENDING_ANALYSIS_QUERY = gql`
  query SpendingAnalysis($month: YearMonth!) {
    spendingAnalysis(month: $month) {
      month
      averageFrom
      averageTo
      groups {
        group
        currentMonthMinor
        monthlyAverageMinor
        differenceMinor
        overAverage
      }
      total {
        group
        currentMonthMinor
        monthlyAverageMinor
        differenceMinor
        overAverage
      }
    }
  }
`;

export const DASHBOARD_QUERY = gql`
  query Dashboard($month: YearMonth!, $year: Int!) {
    dashboard(month: $month) {
      month
      totalIncomeMinor
      totalOutcomeMinor
      balanceMinor
      byCategory {
        category {
          id
          name
        }
        type
        totalMinor
      }
    }
    yearSummary(year: $year) {
      year
      totalIncomeMinor
      totalOutcomeMinor
      balanceMinor
      byCategory {
        category {
          id
          name
        }
        type
        totalMinor
      }
      byMonth {
        month
        totalIncomeMinor
        totalOutcomeMinor
        balanceMinor
      }
    }
  }
`;

export const TRANSACTIONS_QUERY = gql`
  query Transactions($month: YearMonth!, $type: TransactionType) {
    transactions(month: $month, type: $type) {
      id
      type
      amountMinor
      date
      note
      category {
        id
        name
      }
    }
  }
`;

export const TRANSACTION_QUERY = gql`
  query Transaction($id: ID!) {
    transaction(id: $id) {
      id
      type
      amountMinor
      date
      note
      category {
        id
        name
      }
    }
  }
`;

export const CATEGORIES_QUERY = gql`
  query Categories {
    categories {
      id
      name
    }
  }
`;

export const CREATE_TRANSACTION = gql`
  mutation CreateTransaction($input: TransactionInput!) {
    createTransaction(input: $input) {
      id
      date
      type
    }
  }
`;

export const UPDATE_TRANSACTION = gql`
  mutation UpdateTransaction($id: ID!, $input: TransactionInput!) {
    updateTransaction(id: $id, input: $input) {
      id
      type
      amountMinor
      date
      note
      category {
        id
        name
      }
    }
  }
`;

export const DELETE_TRANSACTION = gql`
  mutation DeleteTransaction($id: ID!) {
    deleteTransaction(id: $id)
  }
`;

export interface ImportRow {
  line: number;
  date: string | null;
  amountMinor: number | null;
  sourceCategory: string;
  category: Category | null;
  type: TransactionType | null;
  note: string | null;
  errors: string[];
  possibleDuplicate: boolean;
}

export interface ImportPreview {
  rows: ImportRow[];
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
}

export const PREVIEW_IMPORT = gql`
  query PreviewImport($csv: String!) {
    previewImport(csv: $csv) {
      validCount
      invalidCount
      duplicateCount
      rows {
        line
        date
        amountMinor
        sourceCategory
        category {
          id
          name
        }
        type
        note
        errors
        possibleDuplicate
      }
    }
  }
`;

export const IMPORT_TRANSACTIONS = gql`
  mutation ImportTransactions($input: [TransactionInput!]!) {
    importTransactions(input: $input) {
      importedCount
    }
  }
`;
