// ---- Business details -------------------------------------------------
// Leave a value empty ("") to keep it hidden on the page.
const BUSINESS = {
  whatsapp: "914995395559",   // phone with country code, digits only, e.g. "919876543210"
  phone: "4567849453",      // shown in the footer, e.g. "+91 98765 43210"
  hours: "11 AM to 7 PM, closed on Sundays"       // shown in the footer, e.g. "Mon-Sat, 10 AM to 7 PM"
};

// ---- Supabase ---------------------------------------------------------
// The URL and publishable key live in config.js (not in this file).
// Only the publishable key is ever used here. Never use a secret key.
const SUPABASE_URL = (window.SUPABASE_CONFIG || {}).url || "";
const SUPABASE_KEY = (window.SUPABASE_CONFIG || {}).publishableKey || "";
const supabaseClient =
  SUPABASE_URL && SUPABASE_KEY && window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

// ---- Fill in optional details -----------------------------------------
(function () {
  const phoneEl = document.getElementById("footer-phone");
  const hoursEl = document.getElementById("footer-hours");
  const waEl = document.getElementById("whatsapp");

  if (BUSINESS.phone) {
    phoneEl.textContent = "Phone: " + BUSINESS.phone;
    phoneEl.hidden = false;
  }
  if (BUSINESS.hours) {
    hoursEl.textContent = "Timings: " + BUSINESS.hours;
    hoursEl.hidden = false;
  }
  if (BUSINESS.whatsapp) {
    const text = encodeURIComponent("Hello Lohiya Jewellers, I have a question about your stones.");
    waEl.href = "https://wa.me/" + BUSINESS.whatsapp.replace(/\D/g, "") + "?text=" + text;
    waEl.hidden = false;
  }
})();

// ---- Contact form -----------------------------------------------------
// Saves each enquiry as a new row in public.enquiries.
const form = document.getElementById("contact-form");
const errorEl = document.getElementById("form-error");
const thanksEl = document.getElementById("form-thanks");

form.addEventListener("submit", async function (event) {
  event.preventDefault();

  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const gemstone = document.getElementById("gemstone").value;
  const message = document.getElementById("message").value.trim();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const phoneOk = phone === "" || /^\+?[0-9\s-]{7,15}$/.test(phone);

  let error = "";
  if (!name) error = "Please enter your full name.";
  else if (!emailOk) error = "Please enter a valid email address.";
  else if (!phoneOk) error = "Please enter a valid phone number, or leave it empty.";
  else if (!gemstone) error = "Please choose a gemstone.";
  else if (!message) error = "Please write a message.";

  if (error) {
    errorEl.textContent = error;
    errorEl.hidden = false;
    return;
  }

  errorEl.hidden = true;

  if (!supabaseClient) {
    errorEl.textContent = "The form is not connected yet. Add the Supabase URL and publishable key in config.js.";
    errorEl.hidden = false;
    return;
  }

  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  button.textContent = "Sending...";

  try {
    // Insert only. No .select(), because visitors are not allowed to read rows back.
    const { error: dbError } = await supabaseClient.from("enquiries").insert({
      full_name: name,
      email: email,
      phone: phone || null,
      gemstone_interest: gemstone,
      message: message
    });

    if (dbError) throw dbError;

    form.hidden = true;
    thanksEl.hidden = false;
    form.reset();
  } catch (err) {
    console.error(err);
    errorEl.textContent = "Sorry, your enquiry could not be sent. Please try again.";
    errorEl.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Submit Enquiry";
  }
});
