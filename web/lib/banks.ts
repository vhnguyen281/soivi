/**
 * How English pages name an institution. The registry holds only the Vietnamese legal name, so
 * English pages use the brand name English readers know (by `short_name`) instead of a
 * translated legal name we could get wrong. Unknown institutions fall back to the short name.
 */

const BRAND: Record<string, string> = {
  ABBANK: "ABBANK", ACB: "ACB", AGRIBANK: "Agribank", BACABANK: "Bac A Bank", BAOVIETBANK: "BaoViet Bank",
  BIDV: "BIDV", BVBANK: "BVBank", CIMB: "CIMB Bank Vietnam", EXIMBANK: "Eximbank", FECREDIT: "FE Credit",
  GPBANK: "GPBank", HDBANK: "HDBank", HDSAISON: "HD Saison", HOMECREDIT: "Home Credit Vietnam",
  HONGLEONG: "Hong Leong Bank Vietnam", HSBC: "HSBC Vietnam", KIENLONGBANK: "KienlongBank",
  LOTTEFINANCE: "Lotte Finance", LPBANK: "LPBank", MB: "MB Bank", MBV: "MBV", MSB: "MSB", NAMABANK: "Nam A Bank",
  NCB: "NCB", OCB: "OCB", PGBANK: "PGBank", PUBLICBANK: "Public Bank Vietnam", PVCOMBANK: "PVcomBank",
  SACOMBANK: "Sacombank", SAIGONBANK: "Saigonbank", SCB: "SCB", SEABANK: "SeABank", SHB: "SHB",
  SHINHANBANK: "Shinhan Bank Vietnam", SHINHANFINANCE: "Shinhan Finance", STANDARDCHARTERED: "Standard Chartered Vietnam",
  TECHCOMBANK: "Techcombank", TPBANK: "TPBank", UOB: "UOB Vietnam", VCBNEO: "VCBNeo", VIB: "VIB",
  VIETABANK: "VietABank", VIETBANK: "Vietbank", VIETCOMBANK: "Vietcombank", VIETINBANK: "VietinBank",
  VIKKIBANK: "Vikki Bank", VPBANK: "VPBank", WOORI: "Woori Bank Vietnam",
};

/** The institution's name in the page language: legal name in Vietnamese, brand in English. */
export function institutionName(inst: { short_name: string; legal_name_vi: string }, lang: "vi" | "en"): string {
  return lang === "vi" ? inst.legal_name_vi : (BRAND[inst.short_name] ?? inst.short_name);
}
