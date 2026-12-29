import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./supabase-config.js";

const $ = (selector) => document.querySelector(selector);
const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
const formatPrice = (price) => `₹${Number(price).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const setMessage = (element, message, isError = false) => {
  element.textContent = message;
  element.classList.toggle("error", isError);
};

$("#year").textContent = new Date().getFullYear();

if (SUPABASE_URL.includes("YOUR_PROJECT_ID") || SUPABASE_ANON_KEY.includes("YOUR_SUPABASE")) {
  const setupMessage = "Connect your Supabase project to enable accounts, listings, and promotions. See README.md.";
  setMessage($("#shop-message"), setupMessage, true);
  setMessage($("#auth-message"), setupMessage, true);
} else {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  let currentUser = null;
  let listings = [];
  let activeCategory = "All";
  let sortAscending = true;
  let signUpMode = false;
  const isAdmin = () => currentUser?.app_metadata?.role === "admin";

  function renderProducts() {
    const visibleListings = listings
      .filter((listing) => listing.status === "approved")
      .filter((listing) => activeCategory === "All" || listing.category === activeCategory)
      .sort((first, second) => sortAscending
        ? Number(first.price) - Number(second.price)
        : Number(second.price) - Number(first.price));

    $("#products").innerHTML = visibleListings.map((listing) => {
      const imageUrl = supabase.storage.from("plant-images").getPublicUrl(listing.image_path).data.publicUrl;
      return `<article class="product">
        <img class="product-photo" src="${escapeHTML(imageUrl)}" alt="${escapeHTML(listing.plant_name)}" loading="lazy">
        <div class="product-info">
          <p class="eyebrow">${escapeHTML(listing.category)}</p>
          <h3>${escapeHTML(listing.plant_name)}</h3>
          <p class="product-price">${formatPrice(listing.price)}</p>
          <p>${escapeHTML(listing.description)}</p>
          <div class="product-meta">
            <p><strong>Area:</strong> ${escapeHTML(listing.seller_area)}</p>
            <p><strong>Pickup:</strong> ${escapeHTML(listing.pickup_location)}</p>
          </div>
        </div>
      </article>`;
    }).join("");

    const message = visibleListings.length
      ? `${visibleListings.length} plant${visibleListings.length === 1 ? "" : "s"} available, sorted by price.`
      : "No plants in this category yet. Sign in to list the first one!";
    setMessage($("#shop-message"), message);
  }

  function renderMyListings() {
    const mine = listings.filter((listing) => listing.seller_id === currentUser?.id);
    $("#my-listings").innerHTML = mine.length
      ? mine.map((listing) => `<div class="admin-listing">
          <div><strong>${escapeHTML(listing.plant_name)}</strong><p>${formatPrice(listing.price)} · ${escapeHTML(listing.category)}</p></div>
          <span class="status-pill">${escapeHTML(listing.status)}</span>
        </div>`).join("")
      : '<p class="notice">You haven’t submitted any plants yet.</p>';
  }

  function renderAdminListings() {
    const pending = listings.filter((listing) => listing.status === "pending");
    $("#admin-listings").innerHTML = pending.length
      ? pending.map((listing) => `<article class="admin-listing">
          <div>
            <strong>${escapeHTML(listing.plant_name)} · ${formatPrice(listing.price)}</strong>
            <p>${escapeHTML(listing.category)} · Seller area: ${escapeHTML(listing.seller_area)}</p>
            <p>Pickup: ${escapeHTML(listing.pickup_location)}</p>
          </div>
          <div class="admin-listing-actions">
            <button class="approve" type="button" data-listing-id="${escapeHTML(listing.id)}" data-status="approved">Approve</button>
            <button class="reject" type="button" data-listing-id="${escapeHTML(listing.id)}" data-status="rejected">Reject</button>
          </div>
        </article>`).join("")
      : '<p class="notice">There are no listings waiting for review.</p>';
  }

  function renderAccount() {
    const signedIn = Boolean(currentUser);
    $("#signed-out").hidden = signedIn;
    $("#signed-in").hidden = !signedIn;
    $("#account-link").textContent = signedIn ? "Your account" : "Sign in";
    $("#user-email").textContent = currentUser?.email ?? "";
    $("#admin").hidden = !isAdmin();
    if (signedIn) renderMyListings();
    if (isAdmin()) renderAdminListings();
  }

  async function loadPromotion() {
    const { data, error } = await supabase
      .from("promotion_settings")
      .select("contact_email")
      .eq("id", true)
      .single();
    if (error) throw error;

    const link = $("#promo-contact");
    if (data.contact_email) {
      link.href = `mailto:${encodeURIComponent(data.contact_email)}?subject=${encodeURIComponent("Paid plant promotion")}`;
      link.textContent = `Email ${data.contact_email}`;
      link.removeAttribute("aria-disabled");
    } else {
      link.href = "#promote";
      link.textContent = "Contact admin";
      link.setAttribute("aria-disabled", "true");
    }
    if (isAdmin()) $("#promo-email").value = data.contact_email ?? "";
  }

  async function refreshData() {
    const { data, error } = await supabase
      .from("plant_listings")
      .select("id,seller_id,plant_name,category,price,image_path,seller_area,pickup_location,description,status,created_at")
      .order("price", { ascending: true });
    if (error) throw error;
    listings = data;
    renderProducts();
    if (currentUser) renderMyListings();
    if (isAdmin()) renderAdminListings();
    await loadPromotion();
  }

  $("#categories").addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    activeCategory = button.dataset.category;
    $("#categories").querySelectorAll(".category").forEach((category) => {
      category.classList.toggle("active", category === button);
    });
    renderProducts();
  });

  $("#sort-price").addEventListener("change", (event) => {
    sortAscending = event.target.value === "low";
    renderProducts();
  });

  $("#auth-mode").addEventListener("click", () => {
    signUpMode = !signUpMode;
    $("#auth-submit").textContent = signUpMode ? "Create account" : "Sign in";
    $("#auth-mode").textContent = signUpMode ? "I already have an account" : "Create an account";
    $("#auth-password").autocomplete = signUpMode ? "new-password" : "current-password";
    setMessage($("#auth-message"), "");
  });

  $("#auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("#auth-submit");
    button.disabled = true;
    setMessage($("#auth-message"), signUpMode ? "Creating your account…" : "Signing in…");
    try {
      const credentials = {
        email: $("#auth-email").value.trim(),
        password: $("#auth-password").value,
      };
      const result = signUpMode
        ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      if (signUpMode && !result.data.session) {
        setMessage($("#auth-message"), "Check your email to confirm your account, then sign in.");
      } else {
        currentUser = result.data.user;
        renderAccount();
        await refreshData();
        setMessage($("#auth-message"), "You’re signed in.");
      }
    } catch (error) {
      setMessage($("#auth-message"), error.message || "Could not sign in. Please try again.", true);
    } finally {
      button.disabled = false;
    }
  });

  $("#sign-out").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setMessage($("#listing-message"), error.message, true);
      return;
    }
    currentUser = null;
    renderAccount();
    await refreshData();
  });

  $("#listing-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const photo = formData.get("photo");
    const allowedTypes = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };
    if (!(photo instanceof File) || !allowedTypes[photo.type]) {
      setMessage($("#listing-message"), "Choose a JPG, PNG, or WebP photo.", true);
      return;
    }
    if (photo.size > 5 * 1024 * 1024) {
      setMessage($("#listing-message"), "Photo must be 5 MB or smaller.", true);
      return;
    }

    submitButton.disabled = true;
    setMessage($("#listing-message"), "Uploading your photo and submitting the listing…");
    const imagePath = `${currentUser.id}/${crypto.randomUUID()}.${allowedTypes[photo.type]}`;
    try {
      const { error: uploadError } = await supabase.storage
        .from("plant-images")
        .upload(imagePath, photo, { contentType: photo.type, upsert: false });
      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase.from("plant_listings").insert({
        seller_id: currentUser.id,
        plant_name: String(formData.get("plant_name")).trim(),
        category: formData.get("category"),
        price: Number(formData.get("price")),
        image_path: imagePath,
        seller_area: String(formData.get("seller_area")).trim(),
        pickup_location: String(formData.get("pickup_location")).trim(),
        description: String(formData.get("description")).trim(),
      });
      if (insertError) {
        const { error: cleanupError } = await supabase.storage.from("plant-images").remove([imagePath]);
        if (cleanupError) throw new Error(`${insertError.message} Photo cleanup also failed: ${cleanupError.message}`);
        throw insertError;
      }
      form.reset();
      await refreshData();
      setMessage($("#listing-message"), "Submitted! Your plant will appear in the shop after admin approval.");
    } catch (error) {
      setMessage($("#listing-message"), error.message || "Could not submit your listing. Please try again.", true);
    } finally {
      submitButton.disabled = false;
    }
  });

  $("#admin-listings").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-listing-id]");
    if (!button || !isAdmin()) return;
    button.disabled = true;
    try {
      const { error } = await supabase
        .from("plant_listings")
        .update({ status: button.dataset.status })
        .eq("id", button.dataset.listingId);
      if (error) throw error;
      await refreshData();
    } catch (error) {
      window.alert(`Could not update listing: ${error.message}`);
      button.disabled = false;
    }
  });

  $("#promo-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAdmin()) return;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    setMessage($("#promo-message"), "Saving…");
    try {
      const email = $("#promo-email").value.trim();
      const { error } = await supabase
        .from("promotion_settings")
        .update({ contact_email: email || null })
        .eq("id", true);
      if (error) throw error;
      await loadPromotion();
      setMessage($("#promo-message"), "Promotion contact updated.");
    } catch (error) {
      setMessage($("#promo-message"), error.message || "Could not save the promotion email.", true);
    } finally {
      button.disabled = false;
    }
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user ?? null;
    renderAccount();
    window.setTimeout(() => {
      refreshData().catch((error) => setMessage($("#shop-message"), error.message, true));
    }, 0);
  });

  supabase.auth.getSession().then(({ data, error }) => {
    if (error) throw error;
    currentUser = data.session?.user ?? null;
    renderAccount();
    return refreshData();
  }).catch((error) => {
    setMessage($("#shop-message"), `Could not load the shop: ${error.message}`, true);
    setMessage($("#auth-message"), "Check your Supabase setup and database policies.", true);
  });
}
