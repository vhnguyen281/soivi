/**
 * Sample households for the balance sheet, so a first visit can try the tools without typing everything.
 * Figures are illustrative and set by SoiVí; they describe no real person and come from no publication.
 * Each one shows a different problem the health check and the plan should find.
 */

import type { AssetKind, Job } from "./balanceSheet.ts";

type Lang = "vi" | "en";
export type PresetId = "family" | "executive" | "property" | "owner";
export const PRESETS: PresetId[] = ["family", "executive", "property", "owner"];

export type PresetForm = {
  age: string;
  retirementAge: string;
  lifeExpectancy: string;
  job: Job;
  monthlyIncome: string;
  annualBonus: string;
  incomeGrowth: string;
  monthlySpending: string;
  retirementSpending: string;
  monthlyPension: string;
  monthlyDebtPayment: string;
  assets: { kind: AssetKind; name: string; value: string }[];
  debts: { name: string; balance: string }[];
  goals: { name: string; amount: string; years: string; essential: boolean }[];
  level: string;
  months: string;
  dependents: boolean;
  lifeCover: boolean;
  healthCover: boolean;
};

export const PRESET_NAMES: Record<Lang, Record<PresetId, string>> = {
  vi: {
    family: "Gia đình trẻ, có nhà và con nhỏ",
    executive: "Quản lý cấp cao, nhiều cổ phiếu công ty",
    property: "Nhiều bất động sản, vay nợ lớn",
    owner: "Chủ doanh nghiệp, thu nhập biến động",
  },
  en: {
    family: "Young family with a home and small children",
    executive: "Senior executive with many employer shares",
    property: "Property-heavy, with large loans",
    owner: "Business owner with uneven income",
  },
};

const M = (n: number) => String(n * 1_000_000); // millions of VND as the form's string

export function preset(id: PresetId, lang: Lang): PresetForm {
  const vi = lang === "vi";
  const base = { retirementAge: "60", lifeExpectancy: "85", incomeGrowth: "1", months: "6", dependents: true, healthCover: true };
  switch (id) {
    case "family":
      return {
        ...base,
        age: "38",
        job: "average",
        monthlyIncome: M(45),
        annualBonus: M(60),
        monthlySpending: M(25),
        retirementSpending: M(18),
        monthlyPension: M(7),
        monthlyDebtPayment: M(8),
        assets: [
          { kind: "deposit", name: vi ? "Tiết kiệm" : "Savings", value: M(400) },
          { kind: "stock", name: vi ? "Quỹ cổ phiếu" : "Equity fund", value: M(300) },
          { kind: "gold", name: "SJC", value: M(150) },
          { kind: "home", name: vi ? "Căn hộ" : "Flat", value: M(3_500) },
        ],
        debts: [{ name: vi ? "Vay mua nhà" : "Mortgage", balance: M(900) }],
        goals: [
          { name: vi ? "Học đại học cho con" : "Child's university", amount: M(800), years: "10", essential: true },
          { name: vi ? "Đổi xe" : "New car", amount: M(600), years: "5", essential: false },
        ],
        level: "3",
        lifeCover: true,
      };
    case "executive":
      return {
        ...base,
        age: "45",
        job: "average",
        monthlyIncome: M(150),
        annualBonus: M(600),
        incomeGrowth: "2",
        monthlySpending: M(70),
        retirementSpending: M(50),
        monthlyPension: M(10),
        monthlyDebtPayment: "0",
        assets: [
          { kind: "deposit", name: vi ? "Tiền gửi" : "Deposits", value: M(2_000) },
          { kind: "stock", name: vi ? "Cổ phiếu công ty đang làm (ESOP)" : "Employer shares (ESOP)", value: M(3_000) },
          { kind: "bond", name: vi ? "Quỹ trái phiếu" : "Bond fund", value: M(500) },
          { kind: "home", name: vi ? "Nhà đang ở" : "Home", value: M(9_000) },
        ],
        debts: [],
        goals: [
          { name: vi ? "Du học cho con" : "Child's study abroad", amount: M(4_000), years: "6", essential: true },
          { name: vi ? "Nhà nghỉ dưỡng" : "Holiday home", amount: M(5_000), years: "8", essential: false },
        ],
        level: "4",
        lifeCover: true,
      };
    case "property":
      return {
        ...base,
        age: "52",
        job: "average",
        monthlyIncome: M(80),
        annualBonus: "0",
        monthlySpending: M(40),
        retirementSpending: M(35),
        monthlyPension: M(8),
        monthlyDebtPayment: M(45),
        assets: [
          { kind: "deposit", name: vi ? "Tiền gửi" : "Deposits", value: M(300) },
          { kind: "gold", name: vi ? "Vàng miếng" : "Gold bars", value: M(400) },
          { kind: "home", name: vi ? "Nhà đang ở" : "Home", value: M(6_000) },
          { kind: "property", name: vi ? "Hai căn hộ cho thuê" : "Two rented flats", value: M(10_000) },
          { kind: "property", name: vi ? "Đất ở tỉnh" : "Land in the provinces", value: M(8_000) },
        ],
        debts: [{ name: vi ? "Vay mua đất" : "Land loan", balance: M(5_000) }],
        goals: [{ name: vi ? "Cưới cho con" : "Child's wedding", amount: M(800), years: "3", essential: true }],
        level: "3",
        lifeCover: false,
      };
    case "owner":
      return {
        ...base,
        age: "40",
        job: "volatile",
        monthlyIncome: M(120),
        annualBonus: "0",
        monthlySpending: M(60),
        retirementSpending: M(45),
        monthlyPension: M(5),
        monthlyDebtPayment: M(20),
        assets: [
          { kind: "deposit", name: vi ? "Tiền gửi" : "Deposits", value: M(1_000) },
          { kind: "usd", name: vi ? "Đô la Mỹ" : "US dollars", value: M(500) },
          { kind: "stock", name: vi ? "Cổ phiếu niêm yết" : "Listed shares", value: M(500) },
          { kind: "business", name: vi ? "Phần vốn trong công ty" : "Stake in the company", value: M(15_000) },
          { kind: "home", name: vi ? "Nhà đang ở" : "Home", value: M(5_000) },
        ],
        debts: [{ name: vi ? "Vay cá nhân cho công ty" : "Personal loan for the company", balance: M(3_000) }],
        goals: [
          { name: vi ? "Học đại học cho con" : "Child's university", amount: M(2_000), years: "12", essential: true },
          { name: vi ? "Nghỉ hưu sớm ở tuổi 55" : "Retire early at 55", amount: M(10_000), years: "15", essential: false },
        ],
        level: "4",
        lifeCover: false,
      };
  }
}
