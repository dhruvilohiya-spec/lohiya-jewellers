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

// ---- Chat assistant ---------------------------------------------------
// Questions go to /api/chat (a Vercel function), which asks the Pinecone
// Assistant. No keys are used in the browser.
(function () {
  const launcher = document.getElementById("chat-launcher");
  const panel = document.getElementById("chat-panel");
  const closeBtn = document.getElementById("chat-close");
  const log = document.getElementById("chat-log");
  const chatForm = document.getElementById("chat-form");
  const input = document.getElementById("chat-input");
  const sendBtn = document.getElementById("chat-send");
  const enquiryOpen = document.getElementById("chat-enquiry-open");
  const enquiryForm = document.getElementById("chat-enquiry");
  const enquiryBack = document.getElementById("ce-back");
  const enquiryErr = document.getElementById("ce-error");
  const enquirySubmit = document.getElementById("ce-submit");
  const history = [];
  let greeted = false;

  const fallbackText = function () {
    return "Sorry, I can't answer right now." +
      (BUSINESS.phone ? " Please call " + BUSINESS.phone + "," : " Please") +
      " visit us, or leave an enquiry below.";
  };

  function addMessage(text, who) {
    const el = document.createElement("div");
    el.className = "chat-msg " + who;
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function showChat() {
    enquiryForm.hidden = true;
    chatForm.hidden = false;
    enquiryOpen.hidden = false;
    log.hidden = false;
  }

  function openPanel() {
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    if (!greeted) {
      greeted = true;
      addMessage("Hello! Ask me about our stones, shipping, certificates or buyback.", "bot");
    }
    input.focus();
  }

  function closePanel() {
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  }

  launcher.addEventListener("click", function () { panel.hidden ? openPanel() : closePanel(); });
  closeBtn.addEventListener("click", closePanel);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) closePanel(); });

  chatForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    addMessage(text, "me");
    history.push({ role: "user", content: text });
    sendBtn.disabled = true;
    const waiting = addMessage("Typing...", "bot");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history })
      });
      const data = await res.json();
      if (!res.ok || !data.reply) throw new Error(data.error || "failed");
      waiting.textContent = data.reply;
      history.push({ role: "assistant", content: data.reply });
    } catch (err) {
      console.error(err);
      waiting.textContent = fallbackText();
      history.pop(); // drop the unanswered question so the next one starts clean
    } finally {
      sendBtn.disabled = false;
      log.scrollTop = log.scrollHeight;
      input.focus();
    }
  });

  // Leave an enquiry from inside the chat (same table as the main form).
  enquiryOpen.addEventListener("click", function () {
    chatForm.hidden = true;
    enquiryOpen.hidden = true;
    log.hidden = true;
    enquiryForm.hidden = false;
    document.getElementById("ce-name").focus();
  });
  enquiryBack.addEventListener("click", showChat);

  enquiryForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const name = document.getElementById("ce-name").value.trim();
    const email = document.getElementById("ce-email").value.trim();
    const phone = document.getElementById("ce-phone").value.trim();
    const gemstone = document.getElementById("ce-gemstone").value;
    const message = document.getElementById("ce-message").value.trim();
    let error = "";
    if (!name) error = "Please enter your full name.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) error = "Please enter a valid email address.";
    else if (phone !== "" && !/^\+?[0-9\s-]{7,15}$/.test(phone)) error = "Please enter a valid phone number, or leave it empty.";
    else if (!gemstone) error = "Please choose a gemstone.";
    else if (!message) error = "Please write a message.";
    if (!error && !supabaseClient) error = "Enquiries are not available right now. Please call us.";
    if (error) { enquiryErr.textContent = error; enquiryErr.hidden = false; return; }
    enquiryErr.hidden = true;
    enquirySubmit.disabled = true;
    try {
      const { error: dbError } = await supabaseClient.from("enquiries").insert({
        full_name: name, email: email, phone: phone || null,
        gemstone_interest: gemstone, message: message
      });
      if (dbError) throw dbError;
      enquiryForm.reset();
      showChat();
      addMessage("Thank you, we will get back to you soon.", "bot");
    } catch (err) {
      console.error(err);
      enquiryErr.textContent = "Sorry, your enquiry could not be sent. Please try again.";
      enquiryErr.hidden = false;
    } finally {
      enquirySubmit.disabled = false;
    }
  });
})();
