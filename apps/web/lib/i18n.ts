export type SupportedLocale = "en-IN" | "hi-IN";

const DICTIONARY: Record<SupportedLocale, Record<string, string>> = {
  "en-IN": {
    signOut: "Sign Out",
    light: "Light",
    dark: "Dark",
    notifications: "Notifications",
    markAllRead: "Mark all read",
    noNotifications: "No notifications yet.",
    platformControl: "Facility360 Platform Control",
    authenticated: "Authenticated",
    sendTestAlert: "Test Alert",
  },
  "hi-IN": {
    signOut: "लॉग आउट",
    light: "हल्का थीम",
    dark: "डार्क थीम",
    notifications: "सूचनाएँ",
    markAllRead: "सभी पढ़ा चिह्नित करें",
    noNotifications: "अभी कोई सूचना नहीं है।",
    platformControl: "फ़ैसिलिटी360 प्लेटफ़ॉर्म नियंत्रण",
    authenticated: "सत्यापित उपयोगकर्ता",
    sendTestAlert: "परीक्षण अलर्ट",
  },
};

export function translateUi(locale: SupportedLocale, key: string): string {
  return DICTIONARY[locale]?.[key] ?? DICTIONARY["en-IN"][key] ?? key;
}

export function formatInrCurrency(value: number): string {
  return `₹${Number(value).toLocaleString("en-IN")}`;
}

export function formatIstDate(isoDate: string | Date): string {
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  return date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}
