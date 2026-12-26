const supabaseClient = window.foodieSupabase;
const applicationPanel = document.getElementById("partner-application-panel");
const applicationForm = document.getElementById("partner-application-form");
const applicationStatus = document.getElementById("partner-application-status");
const dashboard = document.getElementById("restaurant-partner-dashboard");
const dashboardStatus = document.getElementById("restaurant-dashboard-status");
const restaurantName = document.getElementById("restaurant-name");
const orderList = document.getElementById("restaurant-order-list");
const refreshButton = document.getElementById("refresh-orders");
const menuForm = document.getElementById("menu-item-form");
const menuFormHeading = document.getElementById("menu-item-form-heading");
const menuList = document.getElementById("partner-menu-list");
const menuStatus = document.getElementById("partner-menu-status");
const menuItemId = document.getElementById("menu-item-id");
const menuItemName = document.getElementById("menu-item-name");
const menuItemCategory = document.getElementById("menu-item-category");
const menuItemPrice = document.getElementById("menu-item-price");
const menuItemAvailable = document.getElementById("menu-item-available");
let loadingOrders = false;
let loadingMenu = false;

function setDashboardStatus(message, type = "info") {
    dashboardStatus.textContent = message;
    dashboardStatus.className = `restaurant-dashboard-status app-status ${type}`;
    dashboardStatus.hidden = !message;
}

function setApplicationStatus(message, type = "info") {
    applicationStatus.textContent = message;
    applicationStatus.className = `partner-application-status ${type}`;
    applicationStatus.hidden = !message;
}

function setMenuStatus(message, type = "info") {
    menuStatus.textContent = message;
    menuStatus.className = `partner-menu-status ${type}`;
    menuStatus.hidden = !message;
}

function formatPrice(value) {
    return `₹${Number(value).toLocaleString("en-IN")}`;
}

function setApplicationFormDisabled(disabled) {
    applicationForm.querySelectorAll("input, textarea, button[type='submit']").forEach(field => {
        field.disabled = disabled;
    });
}

function renderApplication(application) {
    if (!application) {
        applicationForm.reset();
        setApplicationFormDisabled(false);
        setApplicationStatus("");
        return;
    }

    applicationForm.elements.restaurant_name.value = application.restaurant_name || "";
    applicationForm.elements.contact_name.value = application.contact_name || "";
    applicationForm.elements.contact_phone.value = application.contact_phone || "";
    applicationForm.elements.cuisine_type.value = application.cuisine_type || "";
    applicationForm.elements.restaurant_address.value = application.restaurant_address || "";

    if (application.status === "pending") {
        setApplicationStatus(
            "Your application is pending admin review. Menu and order tools unlock after approval.",
            "pending"
        );
        setApplicationFormDisabled(true);
    } else if (application.status === "approved") {
        setApplicationStatus(
            "Your application is approved. A Foodie admin still needs to link this account to its restaurant before partner tools unlock.",
            "success"
        );
        setApplicationFormDisabled(true);
    } else if (application.status === "rejected") {
        const note = application.review_notes ? ` Admin note: ${application.review_notes}` : "";
        setApplicationStatus(
            `Your application was not approved. Update the details and submit again.${note}`,
            "error"
        );
        setApplicationFormDisabled(false);
    } else {
        setApplicationFormDisabled(true);
        setApplicationStatus("The application has an unknown status. Contact Foodie support.", "error");
    }
}

function renderSummary(summary) {
    const orderCount = Number(summary.order_count);
    const newOrders = Number(summary.new_orders);
    const totalOrderValue = Number(summary.total_order_value);

    if (
        !Number.isSafeInteger(orderCount) || orderCount < 0 ||
        !Number.isSafeInteger(newOrders) || newOrders < 0 ||
        !Number.isFinite(totalOrderValue) || totalOrderValue < 0
    ) {
        throw new Error("The restaurant summary returned invalid totals.");
    }

    document.getElementById("summary-order-count").textContent = orderCount.toLocaleString("en-IN");
    document.getElementById("summary-new-orders").textContent = newOrders.toLocaleString("en-IN");
    document.getElementById("summary-order-value").textContent = formatPrice(totalOrderValue);
}

function makeOrderCard(order) {
    const card = document.createElement("article");
    card.className = "restaurant-order-card";

    const header = document.createElement("div");
    header.className = "restaurant-order-header";

    const orderId = document.createElement("h2");
    orderId.textContent = `Order #${order.id.slice(0, 8)}`;

    const status = document.createElement("span");
    status.className = `order-status ${order.status}`;
    status.textContent = order.status;
    header.append(orderId, status);

    const date = document.createElement("p");
    date.className = "order-date";
    date.textContent = new Date(order.created_at).toLocaleString();

    const items = document.createElement("ul");
    items.className = "restaurant-order-items";
    order.items.forEach(item => {
        const listItem = document.createElement("li");
        const itemDescription = document.createElement("span");
        itemDescription.textContent = `${item.quantity} × ${item.name}`;
        const itemPrice = document.createElement("strong");
        itemPrice.textContent = formatPrice(item.price * item.quantity);
        listItem.append(itemDescription, itemPrice);
        items.appendChild(listItem);
    });

    const total = document.createElement("p");
    total.className = "restaurant-order-total";
    total.textContent = `Order total: ${formatPrice(order.total_amount)}`;

    card.append(header, date);

    const deliveryDetails = [];
    if (order.delivery_address) {
        deliveryDetails.push(order.delivery_address);
    }
    if (Number.isFinite(order.delivery_latitude) && Number.isFinite(order.delivery_longitude)) {
        deliveryDetails.push(
            `GPS: ${order.delivery_latitude.toFixed(6)}, ${order.delivery_longitude.toFixed(6)}`
        );
        if (Number.isFinite(order.delivery_accuracy_meters)) {
            deliveryDetails.push(`accuracy ±${Math.round(order.delivery_accuracy_meters)} m`);
        }
    }
    if (deliveryDetails.length > 0) {
        const deliveryLocation = document.createElement("p");
        deliveryLocation.className = "order-delivery-location";
        deliveryLocation.textContent = `Delivery location: ${deliveryDetails.join(" · ")}`;
        card.appendChild(deliveryLocation);
    }

    card.append(items, total);

    const actionsByStatus = {
        placed: [
            { status: "accepted", label: "Accept order", className: "accept-order" },
            { status: "rejected", label: "Reject order", className: "reject-order" }
        ],
        accepted: [
            { status: "preparing", label: "Start preparing", className: "accept-order" }
        ],
        preparing: [
            { status: "delivered", label: "Mark delivered", className: "accept-order" }
        ]
    };
    const actionsForOrder = actionsByStatus[order.status] || [];

    if (actionsForOrder.length > 0) {
        const actions = document.createElement("div");
        actions.className = "restaurant-order-actions";

        actionsForOrder.forEach(action => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = action.className;
            button.textContent = action.label;
            button.addEventListener("click", () => updateOrderStatus(order.id, action.status, card));
            actions.appendChild(button);
        });

        card.appendChild(actions);
    }

    return card;
}

function renderOrders(orders) {
    orderList.replaceChildren();

    if (orders.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-orders";
        empty.textContent = "No orders yet. New customer orders will appear here automatically.";
        orderList.appendChild(empty);
        return;
    }

    orders.forEach(order => orderList.appendChild(makeOrderCard(order)));
}

async function loadOrders() {
    if (!supabaseClient || loadingOrders) {
        return false;
    }

    loadingOrders = true;
    refreshButton.disabled = true;

    try {
        const { data, error } = await supabaseClient.rpc("get_restaurant_dashboard");

        if (error) {
            throw error;
        }
        if (!data || !Array.isArray(data.orders) || !data.summary) {
            throw new Error("Partner database setup is out of date. Run the latest supabase_setup.sql in Supabase SQL Editor.");
        }

        renderSummary(data.summary);
        restaurantName.textContent = data.restaurant_name;
        renderOrders(data.orders);
        setDashboardStatus("");
        return true;
    } catch (error) {
        setDashboardStatus(`Could not load restaurant orders: ${error.message}`, "error");
        orderList.replaceChildren();
        return false;
    } finally {
        loadingOrders = false;
        refreshButton.disabled = false;
    }
}

async function updateOrderStatus(orderId, status, card) {
    const actionButtons = card.querySelectorAll("button");
    actionButtons.forEach(button => {
        button.disabled = true;
    });
    const actionLabels = {
        accepted: "Accepting order...",
        rejected: "Rejecting order...",
        preparing: "Updating order to preparing...",
        delivered: "Marking order delivered..."
    };
    setDashboardStatus(actionLabels[status]);

    try {
        const { error } = await supabaseClient.rpc("set_restaurant_order_status", {
            p_order_id: orderId,
            p_status: status
        });

        if (error) {
            throw error;
        }

        if (await loadOrders()) {
            const resultLabels = {
                accepted: "Order accepted.",
                rejected: "Order rejected.",
                preparing: "Order is being prepared.",
                delivered: "Order marked delivered."
            };
            setDashboardStatus(resultLabels[status], "success");
        }
    } catch (error) {
        setDashboardStatus(`Could not update order: ${error.message}`, "error");
        actionButtons.forEach(button => {
            button.disabled = false;
        });
    }
}

function renderMenu(menuItems) {
    menuList.replaceChildren();

    if (menuItems.length === 0) {
        const empty = document.createElement("p");
        empty.className = "partner-menu-empty";
        empty.textContent = "Your menu is empty. Add your first dish to start receiving orders.";
        menuList.appendChild(empty);
        return;
    }

    menuItems.forEach(item => {
        const card = document.createElement("article");
        card.className = "partner-menu-item";

        const details = document.createElement("div");
        const name = document.createElement("h3");
        name.textContent = item.name;
        const category = document.createElement("p");
        category.textContent = item.category;
        const price = document.createElement("p");
        price.className = "partner-menu-price";
        price.textContent = formatPrice(item.price);
        const availability = document.createElement("p");
        availability.className = `partner-menu-availability${item.is_available ? "" : " unavailable"}`;
        availability.textContent = item.is_available ? "Available to order" : "Not available";
        details.append(name, category, price, availability);

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "partner-menu-edit";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => openMenuForm(item));

        card.append(details, editButton);
        menuList.appendChild(card);
    });
}

function openMenuForm(item = null) {
    menuForm.reset();
    menuItemId.value = item ? String(item.id) : "";
    menuItemName.value = item ? item.name : "";
    menuItemCategory.value = item ? item.category : "";
    menuItemPrice.value = item ? String(item.price) : "";
    menuItemAvailable.checked = item ? item.is_available : true;
    menuFormHeading.textContent = item ? "Edit dish" : "Add a dish";
    menuForm.hidden = false;
    setMenuStatus("");
    menuItemName.focus();
}

async function loadMenu() {
    if (!supabaseClient || loadingMenu) {
        return false;
    }

    loadingMenu = true;

    try {
        const { data, error } = await supabaseClient.rpc("get_restaurant_menu");

        if (error) {
            throw error;
        }
        if (!Array.isArray(data)) {
            throw new Error("Partner menu setup is out of date. Run the latest supabase_setup.sql in Supabase SQL Editor.");
        }

        const menuItems = data.map(item => {
            if (
                !Number.isSafeInteger(item.id) ||
                typeof item.name !== "string" ||
                typeof item.category !== "string" ||
                !Number.isSafeInteger(item.price) ||
                typeof item.is_available !== "boolean"
            ) {
                throw new Error("A menu item returned invalid details.");
            }
            return item;
        });

        renderMenu(menuItems);
        setMenuStatus("");
        return true;
    } catch (error) {
        setMenuStatus(`Could not load your menu: ${error.message}`, "error");
        menuList.replaceChildren();
        return false;
    } finally {
        loadingMenu = false;
    }
}

async function loadPartnerAccess() {
    const { data, error } = await supabaseClient.rpc("get_restaurant_partner_status");

    if (error) {
        throw error;
    }
    if (!data || typeof data.assigned !== "boolean") {
        throw new Error("Partner access setup is out of date. Run the latest supabase_setup.sql in Supabase SQL Editor.");
    }

    if (data.assigned) {
        applicationPanel.hidden = true;
        dashboard.hidden = false;
        restaurantName.textContent = data.restaurant_name || "Restaurant dashboard";
        await Promise.all([loadOrders(), loadMenu()]);
        return;
    }

    dashboard.hidden = true;
    applicationPanel.hidden = false;
    setDashboardStatus("");
    renderApplication(data.application || null);
}

applicationForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submitButton = applicationForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    setApplicationStatus("Submitting your application...");
    let submitted = false;

    try {
        const formData = new FormData(applicationForm);
        const value = name => String(formData.get(name) || "").trim();
        const { error } = await supabaseClient.rpc("submit_restaurant_application", {
            p_restaurant_name: value("restaurant_name"),
            p_contact_name: value("contact_name"),
            p_contact_phone: value("contact_phone"),
            p_cuisine_type: value("cuisine_type"),
            p_restaurant_address: value("restaurant_address")
        });

        if (error) {
            throw error;
        }

        submitted = true;
        setApplicationStatus("Application submitted. It is now pending admin review.", "pending");
        setApplicationFormDisabled(true);
        await loadPartnerAccess();
    } catch (error) {
        setApplicationStatus(
            submitted
                ? `Application submitted, but its status could not be refreshed: ${error.message}`
                : `Could not submit your application: ${error.message}`,
            submitted ? "pending" : "error"
        );
    } finally {
        setApplicationFormDisabled(
            submitted ||
            applicationStatus.classList.contains("pending") ||
            applicationStatus.classList.contains("success")
        );
    }
});

document.getElementById("add-menu-item").addEventListener("click", () => openMenuForm());
document.getElementById("cancel-menu-item").addEventListener("click", () => {
    menuForm.reset();
    menuForm.hidden = true;
    setMenuStatus("");
});

menuForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submitButton = menuForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    setMenuStatus("Saving menu item...");

    try {
        const { error } = await supabaseClient.rpc("upsert_restaurant_menu_item", {
            p_item_id: menuItemId.value ? Number(menuItemId.value) : null,
            p_name: menuItemName.value.trim(),
            p_price: Number(menuItemPrice.value),
            p_category: menuItemCategory.value.trim(),
            p_is_available: menuItemAvailable.checked
        });

        if (error) {
            throw error;
        }

        menuForm.reset();
        menuForm.hidden = true;
        if (await loadMenu()) {
            setMenuStatus("Menu item saved.", "success");
        }
    } catch (error) {
        setMenuStatus(`Could not save menu item: ${error.message}`, "error");
    } finally {
        submitButton.disabled = false;
    }
});

refreshButton.addEventListener("click", loadOrders);

document.getElementById("restaurant-signout").addEventListener("click", async () => {
    if (!supabaseClient) {
        window.location.replace("login.html");
        return;
    }

    try {
        const { error } = await supabaseClient.auth.signOut();

        if (error) {
            throw error;
        }

        window.location.replace("index.html");
    } catch (error) {
        const message = `Could not sign out: ${error.message}`;
        if (dashboard.hidden) {
            setApplicationStatus(message, "error");
        } else {
            setDashboardStatus(message, "error");
        }
    }
});

async function initializeRestaurantDashboard() {
    applicationPanel.hidden = false;
    dashboard.hidden = true;

    if (!supabaseClient) {
        setApplicationStatus(window.foodieSupabaseConfigError, "error");
        return;
    }

    try {
        const { data, error } = await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        if (!data.session) {
            window.location.replace("login.html?next=restaurant");
            return;
        }

        await loadPartnerAccess();
        window.setInterval(() => {
            if (!document.hidden && !dashboard.hidden) {
                loadOrders();
            }
        }, 15000);
    } catch (error) {
        if (dashboard.hidden) {
            setApplicationStatus(`Could not load partner access: ${error.message}`, "error");
        } else {
            setDashboardStatus(`Could not load your restaurant dashboard: ${error.message}`, "error");
        }
    }
}

initializeRestaurantDashboard();
