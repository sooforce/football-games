// Public settings for the online features (leaderboards, head-to-head).
// The publishable key is meant to be public: the database rules (see supabase.sql) only let players
// add scores and read boards, never change or delete anything.
window.FB_CONFIG = {
  supabaseUrl: "https://piyarjqbrukeammeonya.supabase.co",
  supabaseKey: "sb_publishable_7HD5bx7ZJ749F9f5pNPtZw_1kgHwr5a",
  contactEmail: "footballlegacy.app@gmail.com",
  // "Support Football Legacy" button: voluntary donations through PayPal.
  supportUrl: "https://www.paypal.com/donate/?business=ekyriakides9%40gmail.com&currency_code=EUR&item_name=Support%20Football%20Legacy&no_recurring=0",
  // Cloudflare Turnstile site key (public). Empty = bot check off. Turn it on in Supabase only after adding the key here.
  turnstileSiteKey: "0x4AAAAAAGl24011cNmI63qN",
};
