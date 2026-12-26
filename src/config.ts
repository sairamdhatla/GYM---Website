/**
 * Single configuration file for Orugallu's Gym.
 * Change WHATSAPP_PHONE here (country code + number, digits only).
 */
export const SITE_CONFIG = {
  brand: "Orugallu's Gym",
  whatsappPhone: "916281929821",
  phoneDisplay: "+91 6281929821",
  phoneHref: "tel:+916281929821",
  email: "info@youneedthismedia.com",
  whatsappMessage: "Hi, I would like to book a free trial at Orugallu's Gym.",
  ctaLabel: "BOOK YOUR FREE TRIAL",
} as const;

export function getWhatsAppUrl(): string {
  const digits = SITE_CONFIG.whatsappPhone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(SITE_CONFIG.whatsappMessage)}`;
}

/** Brand palette tokens */
export const PALETTE = {
  obsidian: "#0B0B0C",
  steel: "#8A8F98",
  bone: "#F2F0EB",
  volt: "#CCF019",
} as const;

/** Exact copy required by the brief — do not invent extra lines */
export const COPY = {
  headline: "Healthy body anedi oka investment. Daaniki konchem time padutundi.",
  subhead: "Strength training in Warangal. First session free.",
  steel: "No mirror selfies. No shortcuts. Just steel, a coach and a plan.",
  programs: [
    "Beginner Strength. 8 weeks. Learn the squat, the press and the deadlift, safely.",
    "Powerlifting. Three lifts. Get honestly strong at them.",
    "Fat Loss with Weights. Keep the muscle, lose the rest.",
  ],
  howItStarts: [
    "1. Come for a free trial.",
    "2. A coach checks your form.",
    "3. You leave with a plan.",
  ],
  timings: "5 AM to 11 AM. 4 PM to 10 PM. Monday to Saturday.",
  fire: "Steel is made in fire.",
  lift: "Your turn.",
  footer: "Orugallu's Gym, Warangal. Concept website.",
} as const;
