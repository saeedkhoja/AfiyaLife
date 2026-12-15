/* =========================================================
   AfiyaLife — Prostamiks for Men landing
   ========================================================= */
(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  /* ---------- Meta Pixel: lead voronkasi ----------
     PageView        — sahifa ochildi (index.html)
     ViewContent     — forma ekranda ko'rindi
     InitiateCheckout— "Ma'lumot olish" tugmasi bosildi (qaysi tugma: cta)
     FormStart       — formaga yozishni boshladi (custom)
     FormInvalid     — yuborishda xato maydonlar bor (custom)
     Lead            — ariza CRM'ga muvaffaqiyatli tushdi
     LeadFailed      — ariza yuborilmadi, server xatosi (custom)
     Contact         — telefon raqamiga bosildi
     Sog'liqqa oid javoblar (chiplar), ism va telefon Pixelga yuborilmaydi. */
  const PRODUCT = "Prostamiks for Men";
  const BASE = { content_name: PRODUCT, content_type: "product" };
  const send = (method, event, data, opts) => {
    try { window.fbq && window.fbq(method, event, { ...BASE, ...data }, opts); } catch (_) {}
  };
  const track = (event, data, opts) => send("track", event, data, opts);
  const trackCustom = (event, data, opts) => send("trackCustom", event, data, opts);
  const fired = new Set();
  const once = (key, fn) => { if (!fired.has(key)) { fired.add(key); fn(); } };
  const newEventId = (p) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  // telefon raqamiga bosish → Contact
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="tel:"]');
    if (!a) return;
    const where = a.closest("header") ? "header" : a.closest("footer") ? "footer" : a.closest("form") ? "form" : "page";
    track("Contact", { method: "phone", location: where });
  });

  /* ---------- header shadow ---------- */
  const header = $("#header");
  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- reveal on scroll ---------- */
  const anims = $$(".anim").filter((el) => !el.closest(".hero"));
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("is-in");
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
    anims.forEach((el) => io.observe(el));
  } else {
    anims.forEach((el) => el.classList.add("is-in"));
  }

  /* ---------- every CTA → order form ---------- */
  const orderCard = $("#orderCard");
  $$('a[href="#order"]').forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    orderCard.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", "#order");
    orderCard.classList.remove("is-highlight");
    setTimeout(() => orderCard.classList.add("is-highlight"), 500);
    once("initiate", () => track("InitiateCheckout", { cta: a.dataset.cta || "link" }));
  }));

  // forma ekranda ko'rindi → ViewContent (bir marta)
  if ("IntersectionObserver" in window) {
    const vio = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      once("view", () => track("ViewContent", { section: "lead_form" }));
      vio.disconnect();
    }, { threshold: 0.4 });
    vio.observe(orderCard);
  }

  /* ---------- sticky bottom CTA ---------- */
  const sticky = $("#stickyCta");
  const heroCta = $(".hero__cta");
  const orderSec = $("#order");
  let heroCtaVisible = true;
  let orderVisible = false;
  const updateSticky = () => {
    const show = !heroCtaVisible && !orderVisible;
    sticky.classList.toggle("is-visible", show);
    sticky.inert = !show;
  };
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => {
      // CTA hali pastda bo'lsa ham "ko'rinadi" deb hisoblaymiz
      heroCtaVisible = e.isIntersecting || e.boundingClientRect.top > 0;
      updateSticky();
    }).observe(heroCta);
    new IntersectionObserver(([e]) => { orderVisible = e.isIntersecting; updateSticky(); }, { threshold: 0.04 }).observe(orderSec);
  }

  /* ---------- FAQ: one open at a time ---------- */
  const faqs = $$(".faq details");
  faqs.forEach((d) => d.addEventListener("toggle", () => {
    if (d.open) faqs.forEach((o) => { if (o !== d) o.open = false; });
  }));

  /* ---------- toast ---------- */
  const toastEl = $("#toast");
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-show"), 3200);
  }

  /* ---------------------------------------------------------
     LEAD FORM
     API: { name, phone, age (1–120), problem (≤3000) }
     --------------------------------------------------------- */
  const LEAD_API_URL = "https://calora.uz/api/leads/consultation";

  async function sendLead(payload) {
    const res = await fetch(LEAD_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.text().catch(() => "");
    if (!res.ok) throw new Error(`HTTP ${res.status} ${body.slice(0, 300)}`);
    let json = null;
    try { json = JSON.parse(body); } catch (_) { /* javob JSON emas — muvaffaqiyat deb hisoblaymiz */ }
    if (json && (json.isSuccess === false || json.success === false)) throw new Error("API: " + body.slice(0, 300));
  }

  const form = $("#leadForm");
  const formBody = $(".form-body", form);
  const success = $(".form-success", form);
  const fail = $(".form-fail", form);
  const { name: nameInput, phone, age: ageInput, problemText } = form.elements;
  const chips = $$(".chip", form);
  const otherChip = $("[data-other]", form);
  const fieldBox = (key) => $(`[data-field="${key}"]`, form);
  const setError = (key, on) => fieldBox(key).classList.toggle("has-error", on);

  // formaga birinchi marta yozishni boshlash → FormStart (bir marta)
  form.addEventListener("focusin", () => once("formStart", () => trackCustom("FormStart")));

  chips.forEach((chip) => chip.addEventListener("click", () => {
    const on = chip.getAttribute("aria-pressed") !== "true";
    chip.setAttribute("aria-pressed", String(on));
    if (chip === otherChip) {
      problemText.hidden = !on;
      if (on) problemText.focus();
    }
  }));

  // phone mask: +998 90 123 45 67 (prefix is kept)
  const formatPhone = () => {
    const raw = phone.value.replace(/\D/g, "");
    const local = raw.startsWith("998") ? raw.slice(3) : raw;
    const d = ("998" + local).slice(0, 12);
    const parts = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean);
    phone.value = "+" + parts.join(" ") + (d.length === 3 ? " " : "");
  };
  phone.addEventListener("input", () => { formatPhone(); setError("phone", false); });
  phone.addEventListener("focus", () => {
    if (phone.value.replace(/\D/g, "").length < 3) phone.value = "+998 ";
    requestAnimationFrame(() => phone.setSelectionRange(phone.value.length, phone.value.length));
  });

  ageInput.addEventListener("input", () => {
    ageInput.value = ageInput.value.replace(/\D/g, "").slice(0, 2);
    setError("age", false);
    if (ageInput.value.length === 2) phone.focus();
  });
  nameInput.addEventListener("input", () => setError("name", false));

  // Enter → next field instead of an early submit
  nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ageInput.focus(); } });
  ageInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); phone.focus(); } });

  function collect() {
    const picked = chips
      .filter((c) => c !== otherChip && c.getAttribute("aria-pressed") === "true")
      .map((c) => c.dataset.value);
    const other = otherChip.getAttribute("aria-pressed") === "true" ? problemText.value.trim() : "";
    if (other) picked.push(other);
    return {
      name: nameInput.value.trim().slice(0, 100),
      phone: "+" + phone.value.replace(/\D/g, ""),
      age: parseInt(ageInput.value, 10),
      problem: (picked.length ? picked.join(", ") : `Ma'lumot so'radi: ${PRODUCT}`).slice(0, 3000),
    };
  }

  function validate(d) {
    const errors = {
      name: d.name.length < 2,
      age: !(d.age >= 18 && d.age <= 99),
      phone: !/^\+998\d{9}$/.test(d.phone),
    };
    Object.entries(errors).forEach(([k, v]) => setError(k, v));
    const first = ["name", "age", "phone"].find((k) => errors[k]);
    if (first) {
      const input = $("input", fieldBox(first));
      input.scrollIntoView({ behavior: "smooth", block: "center" });
      input.focus({ preventScroll: true });
    }
    return !first;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.classList.contains("is-sending")) return;
    const data = collect();
    if (!validate(data)) {
      const bad = ["name", "age", "phone"].filter((k) => fieldBox(k).classList.contains("has-error"));
      trackCustom("FormInvalid", { fields: bad.join(",") });
      toast("Iltimos, qizil maydonlarni to'ldiring");
      return;
    }

    fail.hidden = true;
    form.classList.add("is-sending");
    try {
      await sendLead(data);
      $("[data-success-name]", form).textContent = data.name;
      $("[data-success-phone]", form).textContent = phone.value;
      formBody.hidden = true;
      success.hidden = false;
      orderCard.scrollIntoView({ behavior: "smooth", block: "start" });
      // eventID — keyinchalik Conversions API ulansa, takrorlanishni oldini oladi
      track("Lead", { lead_source: "landing_form", age_group: data.age < 35 ? "18-34" : data.age < 50 ? "35-49" : "50+" }, { eventID: newEventId("lead") });
    } catch (err) {
      console.error("[AfiyaLife] lead yuborilmadi:", err);
      trackCustom("LeadFailed", { reason: String(err && err.message || err).slice(0, 80) });
      fail.hidden = false;
      fail.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      form.classList.remove("is-sending");
    }
  });

  $("[data-reset]", form).addEventListener("click", () => {
    form.reset();
    chips.forEach((c) => c.setAttribute("aria-pressed", "false"));
    problemText.hidden = true;
    phone.value = "+998 ";
    success.hidden = true;
    formBody.hidden = false;
  });
})();
